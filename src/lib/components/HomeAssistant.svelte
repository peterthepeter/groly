<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { currentLang, t } from '#lib/i18n.svelte';
	import { grolyIntegration } from '#lib/homeAssistantLinks';
	import { X, ExternalLink, ChevronDown, ChevronLeft, ChevronRight, Copy, Check } from '@lucide/svelte';
	import SettingsToggleRow from './SettingsToggleRow.svelte';
	import ManageSheetShell from './supplements/ManageSheetShell.svelte';

	let { userId, onclose }: { userId: string; onclose: () => void } = $props();
	type Connection = { id: string; listIds: string[]; revision: number; lastConfirmedAt: number | null; active: boolean };
	type Access = { owned: { id: string; name: string }[]; connection: Connection | null };
	let access = $state<Access>();
	let current = $derived(access?.connection);
	let ids = $state<string[]>([]);
	let key = $state('');
	let busy = $state(false);
	let status = $state('');
	type View = 'select' | 'guide' | 'setup' | 'lists' | 'options';
	let view = $state<View>('select');
	let copied = $state('');
	const removing = $derived(current?.listIds.some(id => !ids.includes(id)));
	const origin = window.location.origin;
	const local = !location.hostname.includes('.') || /(^127\.|^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\.|\.local$|\.lan$|^\[)/i.test(location.hostname);
	const dirty = $derived(current && (current.listIds.length !== ids.length ||
		ids.some(id => !current?.listIds.includes(id))));

	const subtitle = $derived(!access ? null : view === 'lists' ? t.ha_manage
		: view === 'options' ? t.ha_options : view === 'guide' ? t.ha_guide
		: view === 'select' ? t.ha_select : t.ha_connect);
	let content: HTMLDivElement;

	function advance() {
		if (!current) return manage('create');
		if (dirty) return manage('update');
		return show('setup');
	}

	function dismiss() {
		if (!busy && (!key || confirm(t.ha_close_key))) onclose();
	}

	async function show(next: View) {
		status = copied = '';
		view = next;
		await tick();
		if (content?.parentElement) content.parentElement.scrollTop = 0;
	}

	function resetSelection() {
		ids = [...(current?.listIds ?? [])];
		key = '';
		unavailable = false;
		void show(!current ? 'select' : current.lastConfirmedAt ? 'lists' : 'setup');
	}

	function toggle(id: string) {
		status = '';
		ids = ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id];
	}

	async function manage(action?: 'create' | 'update' | 'rotate' | 'revoke') {
		if (busy || (action === 'rotate' && !confirm(t.ha_confirm_rotate))
			|| (action === 'revoke' && !confirm(t.ha_confirm_revoke))) return;
		busy = true;
		status = '';
		const headers = { 'X-Groly-User': userId, 'Content-Type': 'application/json' };
		const url = '/api/ha/connections';
		try {
			if (action) {
				const response = await fetch(url, { method: 'POST', headers, redirect: 'error',
					body: JSON.stringify({ action, id: current?.id, revision: current?.revision,
						...(action === 'create' || action === 'update' ? { listIds: ids } : {}) }) });
				if (!response.ok) throw new Error();
				const result = await response.json();
				if (action === 'create' || action === 'rotate') {
					// The one-time key must remain available even if a subsequent refresh fails.
					key = result.key;
					access!.connection = { id: result.id, revision: result.revision, listIds: [...ids],
						lastConfirmedAt: null, active: false };
					unavailable = false;
					await show('setup');
					return;
				}
				if (action === 'update' && current && view === 'select') {
					// Keep the one-time key in memory when editing grants mid-setup.
					current.revision = result.revision;
					current.listIds = [...ids];
					await show('setup');
					return;
				}
			}
			const response = await fetch(url, { headers, redirect: 'error' });
			if (!response.ok) throw new Error();
			const fresh: Access = await response.json();
			access = fresh;
			resetSelection();
			if (action === 'update') status = t.ha_saved;
			else if (action === 'revoke') status = t.ha_revoked;
		} catch {
			if (!key) access = undefined;
			status = t.ha_error;
		} finally { busy = false; }
	}
	onMount(() => { void manage(); });

	let unavailable = $state(false);

	// Refresh only while the connection details are visible. Never persist the one-time key.
	$effect(() => {
		const connection = current;
		if (!connection || view === 'lists' || view === 'select' || busy) return;
		const controller = new AbortController();
		let loading = false;
		async function refresh() {
			if (loading || document.hidden) return;
			loading = true;
			try {
				const response = await fetch('/api/ha/connections', {
					headers: { 'X-Groly-User': userId }, redirect: 'error', cache: 'no-store',
					signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)])
				});
				if (!response.ok) throw new Error();
				const fresh: Access = await response.json();
				if (controller.signal.aborted || busy || current !== connection) return;
				if (!fresh.connection || fresh.connection.id !== connection?.id ||
					fresh.connection.revision !== connection.revision) {
					access = fresh;
					resetSelection();
					return;
				}
				connection.lastConfirmedAt = fresh.connection.lastConfirmedAt;
				connection.active = fresh.connection.active;
				unavailable = false;
			} catch {
				if (!controller.signal.aborted) unavailable = true;
			} finally { loading = false; }
		}
		if (view !== 'setup' || !key) void refresh();
		const timer = setInterval(refresh, connection.lastConfirmedAt ? 15000 : 4000);
		document.addEventListener('visibilitychange', refresh);
		return () => {
			controller.abort();
			clearInterval(timer);
			document.removeEventListener('visibilitychange', refresh);
		};
	});

	async function copy(label: string, value: string) {
		try {
			await navigator.clipboard.writeText(value);
			copied = label;
			status = t.ha_copied;
		} catch { status = t.ha_manual; }
	}
</script>

{#snippet value(label: string, text: string)}
	<div class="manage-settings-row">
		<div class="flex items-center justify-between gap-2">
			<strong>{label}</strong>
			<button class="copy" aria-label={label + ' · ' + t.ha_copy} onclick={() => copy(label, text)}>
				{#if copied === label}<Check size={18} />{:else}<Copy size={17} />{/if}
			</button>
		</div>
		<code>{text}</code>
	</div>
{/snippet}

{#snippet connectionStatus()}
	{#if current}
		<div class="col-span-2 text-sm" aria-live="polite">
			<strong class:confirmed={!unavailable && current.active}>
				{unavailable ? t.ha_unavailable : current.active ? t.ha_active : current.lastConfirmedAt ? t.ha_stale : t.ha_waiting}
			</strong>
			{#if current.lastConfirmedAt}
				<p class="hint">{t.ha_last} · {new Date(current.lastConfirmedAt * 1000).toLocaleString(currentLang(), { dateStyle: 'short', timeStyle: 'short' })}</p>
			{/if}
		</div>
	{/if}
{/snippet}

{#snippet credentials()}
	<div class="manage-settings-surface">
		{@render value(t.ha_address, origin)}
		{#if key}{@render value(t.ha_key, key)}{/if}
	</div>
	{#if local}<p class="hint">{t.ha_local}</p>{/if}
	{#if location.protocol !== 'https:'}<p class="hint">{t.ha_http}</p>{/if}
{/snippet}

{#snippet permissions(data: Access)}
	<div>
		<h3 class="manage-section-title">{t.ha_lists}</h3>
		<div class="manage-settings-surface permissions">
			{#each data.owned as list (list.id)}
				<SettingsToggleRow label={list.name} checked={ids.includes(list.id)} disabled={busy} onchange={() => toggle(list.id)} />
			{:else}<p class="px-5 py-3">{t.ha_empty}</p>{/each}
		</div>
		{#if view === 'select' && data.owned.length}<p class="hint mt-2">{t.ha_rights}</p>{/if}
	</div>
{/snippet}

{#snippet installation()}
	<div>
		<h3 class="manage-section-title">{t.ha_install}</h3>
		<div class="manage-settings-surface">
			<a class="action" href={grolyIntegration.hacs} target="_blank" rel="noopener noreferrer">
				{t.ha_open_hacs} <ExternalLink size={16} />
			</a>
			<details>
				<summary>{t.ha_hacs_repository}<ChevronDown size={16} /></summary>
				<div class="manage-stack">
					{@render value(t.ha_repository, grolyIntegration.github)}
					<p>{t.ha_steps}</p>
				</div>
			</details>
		</div>
		<p class="hint mt-2">{t.ha_requirements}</p>
	</div>
	<p>{t.ha_install_finish}</p>
	<p>{t.ha_setup}</p>
	<div class="manage-settings-surface">
		<details>
			<summary>{t.ha_troubleshoot}<ChevronDown size={16} /></summary>
			<div class="manage-stack"><p>{t.ha_fallback}</p><p>{t.ha_errors}</p></div>
		</details>
	</div>
{/snippet}

{#snippet keyActions()}
	<button class="manage-secondary" disabled={busy} onclick={() => manage('rotate')}>{t.ha_rotate}</button>
	<button class="manage-danger" disabled={busy} onclick={() => manage('revoke')}>{t.ha_revoke}</button>
{/snippet}

<ManageSheetShell title="Home Assistant" {subtitle} accent="var(--color-primary)" onclose={dismiss} zIndex={120}>
	{#snippet headerActions()}<button class="close" aria-label={t.ha_close} onclick={dismiss}><X size={20} /></button>{/snippet}
	{#snippet body()}
		<div class="manage-stack guide" bind:this={content}>
			{#if !access}
				{#if busy}<p>{t.shortcut_lists_loading}</p>{/if}
			{:else if view === 'lists'}
				<p>{removing ? t.ha_removal : t.ha_edit_access}</p>
				{@render permissions(access)}
			{:else if view === 'select'}
				<p>{t.ha_intro}</p>
				{@render permissions(access)}
				{#if removing}<p>{t.ha_removal}</p>{/if}
			{:else if view === 'options'}
				{@render connectionStatus()}
				{@render credentials()}
				<button class="manage-secondary" disabled={busy} onclick={() => show('guide')}>{t.ha_guide}</button>
				<p class="hint">{t.ha_hidden}</p>
				{@render keyActions()}
			{:else if view === 'guide'}
				{@render credentials()}
				{@render installation()}
			{:else}
				{#if current?.active && !unavailable}
					<p>{t.ha_success}</p>
				{:else}
					<p>{key ? t.ha_once : t.ha_continue}</p>
				{/if}
				{@render credentials()}
				{#if !current?.lastConfirmedAt}
					{@render installation()}
					{#if !key}{@render keyActions()}{/if}
				{/if}
			{/if}
		</div>
	{/snippet}
	{#snippet footer()}
		{#if status}<span class="col-span-2 text-sm" role="status">{status}</span>{/if}
		{#if !access}
			<button class="manage-secondary" onclick={onclose}>{t.ha_close}</button>
			<button class="manage-primary" disabled={busy} onclick={() => manage()}>{t.offline_retry}</button>
		{:else if view === 'lists'}
			{#if dirty}
				<button class="manage-secondary" disabled={busy} onclick={resetSelection}>{t.list_cancel}</button>
				<button class="manage-primary" disabled={busy} onclick={() => manage('update')}>{t.ha_save}</button>
			{:else}
				<button class="manage-secondary" disabled={busy} onclick={() => show('options')}>{t.ha_connection}</button>
				<button class="manage-primary" onclick={onclose}>{t.ha_done}</button>
			{/if}
		{:else if view === 'select'}
			<button class="manage-secondary" disabled={busy} onclick={dismiss}>{t.list_cancel}</button>
			<button class="manage-primary" disabled={busy || (!ids.length && !current)} onclick={advance}>
				{t.ha_next}<ChevronRight size={17} />
			</button>
		{:else if view === 'setup'}
			{@render connectionStatus()}
			<button class="manage-secondary" disabled={busy} onclick={() => show('select')}>
				<ChevronLeft size={17} />{t.ha_back}
			</button>
			{#if current?.lastConfirmedAt}
				<button class="manage-primary" onclick={onclose}>{t.ha_done}</button>
			{:else}
				<button class="manage-secondary" disabled={busy} onclick={dismiss}>{t.ha_later}</button>
			{/if}
		{:else}
			<button class="manage-secondary" disabled={busy} onclick={() => show(view === 'guide' ? 'options' : 'lists')}>{t.ha_back}</button>
			<button class="manage-primary" disabled={busy} onclick={onclose}>{t.ha_done}</button>
		{/if}
	{/snippet}
</ManageSheetShell>

<style>
	.guide { justify-content: safe flex-end; font-size: 14px; line-height: 1.45; color: var(--color-on-surface); overflow-wrap: anywhere; }
	p { color: var(--color-on-surface-variant); }
	.hint { font-size: 12px; line-height: 1.5; }
	code { display: block; font-size: 13px; padding-bottom: 10px; user-select: all; -webkit-user-select: all; }
	.permissions :global(.settings-toggle-row + .settings-toggle-row) { border-top: 1px solid var(--bubble-container-border); }
	.close, a, .copy { display: flex; align-items: center; gap: 8px; min-height: 40px; color: var(--color-on-surface-variant); font-weight: 600; }
	summary, .action { display: flex; align-items: center; gap: 8px; font-weight: 550; width: 100%; justify-content: space-between; min-height: 44px; padding: 0 20px; color: var(--color-on-surface); text-align: left; }
	.close, .copy { width: 40px; justify-content: center; }
	.confirmed, .copy, a { color: var(--color-primary); }
	summary { cursor: pointer; list-style: none; }
	summary::-webkit-details-marker { display: none; }
	summary :global(svg), .action :global(svg) { flex: none; color: var(--color-on-surface-variant); }
	details[open] summary :global(svg) { transform: rotate(180deg); }
	details > div { padding: 0 20px 12px; }
	.action + details { border-top: 1px solid var(--bubble-container-border); }
	button.manage-primary { color: var(--color-on-primary); }
	button.manage-primary:disabled { background: var(--color-surface-container); color: var(--color-on-surface-variant); }
</style>
