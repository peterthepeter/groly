<script lang="ts">
	import '../app.css';
	import { onMount, untrack } from 'svelte';
	import { initLanguage, currentLang, t } from '#lib/i18n.svelte';
	import { dispatch, on } from '#lib/sseStore.svelte';
	import type { ItemMoveFailure, ItemMoveListCounts } from '#lib/itemMoves';
	import type { OfflineItem } from '#lib/sync/db';
	import { initUpdateDetection, checkForUpdate } from '#lib/stores/pwa.svelte';
	import { initResumeOrchestrator } from '#lib/resumeOrchestrator';
	import { afterNavigate, onNavigate } from '$app/navigation';
	import WhatsNewModal from '#lib/components/WhatsNewModal.svelte';
	import ShortcutMenu from '#lib/components/ShortcutMenu.svelte';
	import { shortcuts, shortcutMenu } from '#lib/shortcuts.svelte';
	import { LATEST_CHANGES } from '#lib/changelog';
	import { browser } from '$app/env';
	import { userSettings } from '#lib/userSettings.svelte';
	import { installApiFetchTimeout } from '#lib/apiTimeout';
	import { cacheItemsData, cacheListActivity, deleteOfflineItem, initSync } from '#lib/sync/manager';
	import { setServiceWorkerAccount, syncDevicePush, watchDeviceLogout } from '#lib/deviceSession';

	// Früh genug, dass es vor den ersten Seiten-Loadern greift (Layout-Script läuft
	// vor dem Mounten der Seiten). Schützt alle Lese-Anfragen gegen tote Verbindungen
	// nach iOS-Standby. Idempotent.
	if (browser) installApiFetchTimeout();

	let whatsNewOpen = $state(false);
	let signedOutInOtherTab = $state(false);
	let moveFailure = $state<ItemMoveFailure | null>(null);
	const moveFailureText = $derived(moveFailure === 'target_unavailable' ? t.item_move_target_unavailable
		: moveFailure === 'source_unavailable' ? t.item_move_source_unavailable
		: moveFailure === 'item_changed' ? t.item_move_conflict : t.item_move_failed);

	let { data, children } = $props();
	const activeUserId = $derived(signedOutInOtherTab ? null : data.user?.id ?? null);

	if (browser) untrack(() => initSync(activeUserId));
	$effect(() => {
		const userId = activeUserId;
		moveFailure = null;
		if (userId) return on('item_move_changed', event => {
			if (event.userId === userId && event.reason) moveFailure = event.reason as ItemMoveFailure;
		});
	});

	$effect.pre(() => {
		if (!browser || signedOutInOtherTab) return;
		initSync(activeUserId);
		void initLanguage(activeUserId, data.settings ?? {}, data.settingsRevision ?? 0, data.anonymousLang);
	});

	afterNavigate(() => {
		checkForUpdate();
		shortcutMenu.hide();
	});

	onNavigate((navigation) => {
		if (typeof document === 'undefined' || !('startViewTransition' in document)) return;
		return new Promise((resolve) => {
			const transition = document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});
			// Opening a push action immediately replaces its query URL. That can
			// skip the previous animation, which WebKit reports through ready.
			// Navigation still completes normally when only the animation is skipped.
			void transition.ready.catch(() => {});
		});
	});

	function applyTheme(theme: 'system' | 'light' | 'dark') {
		if (theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
		else if (theme === 'light') document.documentElement.setAttribute('data-theme', 'light');
		else document.documentElement.removeAttribute('data-theme');
	}

	function applyColorScheme(scheme: 'forest' | 'classic' | 'indigo') {
		if (scheme === 'classic' || scheme === 'indigo') document.documentElement.setAttribute('data-color-scheme', scheme);
		else document.documentElement.removeAttribute('data-color-scheme');
	}

	$effect(() => { applyTheme(userSettings.theme); });
	$effect(() => { applyColorScheme(userSettings.colorScheme); });
	$effect(() => {
		if (!browser || signedOutInOtherTab) return;
		void setServiceWorkerAccount(activeUserId);
		if (activeUserId) void syncDevicePush(activeUserId);
	});

	$effect(() => {
		if (!browser || !activeUserId) return;
		return watchDeviceLogout(activeUserId, () => {
			signedOutInOtherTab = true;
			initSync(null);
			window.location.replace('/login');
		});
	});

	onMount(() => {
		initUpdateDetection();
		initResumeOrchestrator();

// "Was ist neu" nach Update anzeigen – nur wenn eingeloggt
		if (data.user) {
			const lastVersion = localStorage.getItem('groly_last_version');
			if (lastVersion && lastVersion !== LATEST_CHANGES.version) {
				// Modal öffnen — localStorage wird erst beim Schließen aktualisiert,
				// damit ein gleichzeitiger SW-Reload den "ungelesen"-Status nicht killt.
				whatsNewOpen = true;
			} else if (!lastVersion) {
				// Erststart: Version still im localStorage einpflegen, kein Modal.
				localStorage.setItem('groly_last_version', LATEST_CHANGES.version);
			}
		}

	});

	$effect(() => {
		const userId = activeUserId ?? '';
		if (!browser || !userId) return;

		let sse: EventSource | null = null;
		let retryDelay = 1000;
		let retryTimeout: ReturnType<typeof setTimeout> | null = null;
		let connected = false;
		let messages = Promise.resolve();

		async function receiveMessage(event: Record<string, unknown>) {
			if (userId !== activeUserId) return;
			if (event.listCounts && typeof event.listId === 'string') {
				const counts = event.listCounts as ItemMoveListCounts;
				try {
					if (event.type === 'item_added') {
						const item = event.item as OfflineItem;
						await cacheItemsData([item], userId);
						await cacheListActivity(event.listId, counts.updatedAt, item.isChecked ? 0 : 1, 1, { itemId: item.id, counts });
					} else if (event.type === 'item_deleted') {
						const itemId = event.id as string;
						await deleteOfflineItem(itemId, event.listId, event.itemRevision as number);
						await cacheListActivity(event.listId, counts.updatedAt, event.wasChecked ? 0 : -1, -1, { itemId, counts });
					}
				} catch (error) { console.error('Could not cache shopping list move', error); }
			}
			if (userId === activeUserId) dispatch(event);
		}

		function connectSSE() {
			sse = new EventSource(`/api/events?userId=${encodeURIComponent(userId)}`);
			sse.onopen = () => {
				retryDelay = 1000;
				if (connected) dispatch({ type: 'sse_connected' });
				connected = true;
			};
			sse.onmessage = (e) => {
				try {
					const event = JSON.parse(e.data);
					messages = messages.then(() => receiveMessage(event)).catch(error => console.error('Could not apply list event', error));
				} catch { /* JSON-Parse-Fehler ignorieren */ }
			};
			sse.onerror = () => {
				sse?.close();
				retryTimeout = setTimeout(connectSSE, retryDelay);
				retryDelay = Math.min(retryDelay * 2, 30_000);
			};
		}

		// Verbindung hart neu aufbauen. Auf iOS 18 feuert EventSource.onerror nach dem
		// Backgrounding NICHT und readyState bleibt fälschlich OPEN — wir dürfen uns also
		// NICHT auf readyState verlassen, sondern schließen bedingungslos die alte
		// (verhindert gestapelte Server-Streams) und verbinden frisch.
		function reconnectSSE() {
			if (retryTimeout !== null) { clearTimeout(retryTimeout); retryTimeout = null; }
			sse?.close();
			retryDelay = 1000;
			connectSSE();
		}

		// Nach längerer Abwesenheit (iOS-Suspend/Standby) ist die SSE-Verbindung meist
		// tot, meldet sich aber nicht. Beim Sichtbar-werden frisch verbinden, wenn die
		// App nennenswert weg war — kurze Tab-Wechsel lösen keinen Reconnect aus.
		let hiddenSince = 0;
		function handleVisibility() {
			if (document.visibilityState === 'hidden') { hiddenSince = Date.now(); return; }
			const away = hiddenSince ? Date.now() - hiddenSince : 0;
			hiddenSince = 0;
			if (away > 10_000) reconnectSSE();
		}

		connectSSE();
		window.addEventListener('online', reconnectSSE);
		document.addEventListener('visibilitychange', handleVisibility);

		return () => {
			sse?.close();
			if (retryTimeout !== null) clearTimeout(retryTimeout);
			window.removeEventListener('online', reconnectSSE);
			document.removeEventListener('visibilitychange', handleVisibility);
		};
	});
</script>

<svelte:head>
	<title>Groly</title>
</svelte:head>

{#if !signedOutInOtherTab}
	<div class="max-w-[430px] mx-auto relative">
		{#key activeUserId}
			{@render children()}
		{/key}
	</div>
	{#if moveFailure}
		<div class="fixed inset-x-4 z-[65] mx-auto flex max-w-[398px] items-center gap-2 rounded-xl border px-4 py-2"
			style="top: calc(env(safe-area-inset-top) + 4.25rem); background: var(--modal-bg); border-color: var(--bubble-container-border);">
			<p role="alert" class="flex-1 text-sm" style="color: var(--color-error)">{moveFailureText}</p>
			<button type="button" class="min-h-11 shrink-0 text-sm font-semibold" onclick={() => moveFailure = null}>{t.close}</button>
		</div>
	{/if}

	<!--
		iOS keyboard bridge: focused synchronously in the shortcut gesture handler
		before goto() so that iOS keeps the keyboard context alive across navigation.
		Focus then transfers to the real input when AddItemBar mounts.
	-->
	<input
		id="ios-keyboard-bridge"
		type="text"
		aria-hidden="true"
		readonly
		tabindex="-1"
		style="position:fixed; left:-9999px; top:0; opacity:0; pointer-events:none; width:1px; height:1px;"
	/>

	{#if whatsNewOpen}
		<WhatsNewModal
			version={LATEST_CHANGES.version}
			items={currentLang() === 'en' ? LATEST_CHANGES.en : LATEST_CHANGES.de}
			intro={LATEST_CHANGES.intro?.[currentLang()]}
			onClose={() => {
				whatsNewOpen = false;
				localStorage.setItem('groly_last_version', LATEST_CHANGES.version);
			}}
		/>
	{/if}

	<!-- ShortcutMenu at root level — avoids BottomNav's z-30 stacking context -->
	{#if shortcutMenu.open}
		<ShortcutMenu shortcuts={shortcuts.list} onClose={shortcutMenu.hide} />
	{/if}
{/if}
