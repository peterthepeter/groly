import { clearMissingChecklistSection, orderChecklistRows, type ChecklistSectionChoice, type ChecklistSettings, type ListKind } from '#lib/checklists';
import type { RecipeCategory } from '#lib/recipeCategories';
import { dispatch } from '#lib/sseStore.svelte';
import { offlineDb, type AccountCache } from './db';
import { cachedForUser, migrateAccountCache } from './accountCache';
import { setApiUserId } from '#lib/apiTimeout';
import type { OfflineList, OfflineItem, OfflineSupplement, OfflineSupplementLog, OfflineRecipe, OfflineRecipeDetail, OfflineWaterLog, OfflineCaffeineLog, OfflineMeditationLog, OfflineCaffeineDrink, OfflineCategoryPreference, OfflineUserSettings, OfflineFavorite, PendingMutation } from './db';
import { networkStore } from '#lib/stores/online.svelte';
import { isValidCategoryKey } from '#lib/categories';
import { normalizeCategoryPreferenceName, resolveCategoryOverrideForCreate } from '#lib/categoryPreferences';
import { canWriteShoppingList, type ItemMoveChanges, type ItemMoveFailure, type ItemMoveListCounts } from '#lib/itemMoves';
import type { UserSettings } from '#lib/userSettingsTypes';
import {
	applyUserSettingsPatch,
	combineUserSettingsPatches,
	sanitizeUserSettingsPatch,
	userSettingsPatchMatches,
	type UserSettingsPatch
} from '#lib/userSettingsSync';

let activeUserId: string | null = null;
let accountReady: Promise<void> = Promise.resolve();
let accountMigrationStarted = false;

async function scopedRows<T extends AccountCache>(read: () => Promise<T[]>, userId = activeUserId): Promise<T[]> {
	await accountReady;
	if (!userId || activeUserId !== userId) return [];
	return (await read()).filter(row => cachedForUser(row, userId));
}
let syncInitialized = false;
let drainPromise: Promise<void> | null = null;
let drainingUserId: string | null = null;
let drainAgain = false;

type SupplementLogSyncResult = {
	log: OfflineSupplementLog;
	stockQuantity: number | null;
};

type SupplementLogSyncHandler = (result: SupplementLogSyncResult) => void;
const supplementLogSyncHandlers = new Set<SupplementLogSyncHandler>();

export function onSupplementLogSynced(handler: SupplementLogSyncHandler): () => void {
	supplementLogSyncHandlers.add(handler);
	return () => supplementLogSyncHandlers.delete(handler);
}

function readSupplementLogSyncResult(value: unknown): SupplementLogSyncResult | null {
	if (typeof value !== 'object' || value === null) return null;
	const body = value as Record<string, unknown>;
	if (typeof body.log !== 'object' || body.log === null) return null;
	const log = body.log as Record<string, unknown>;
	if (
		typeof log.id !== 'string' ||
		typeof log.supplementId !== 'string' ||
		typeof log.amount !== 'number' ||
		typeof log.loggedAt !== 'number' ||
		(body.stockQuantity !== null && typeof body.stockQuantity !== 'number')
	) return null;
	return {
		log: {
			id: log.id,
			userId: typeof log.userId === 'string' ? log.userId : activeUserId ?? undefined,
			supplementId: log.supplementId,
			amount: log.amount,
			loggedAt: log.loggedAt,
			note: typeof log.note === 'string' ? log.note : null,
			clientLogId: typeof log.clientLogId === 'string' ? log.clientLogId : null,
			stockDeducted: typeof log.stockDeducted === 'number' ? log.stockDeducted : null,
			createdAt: typeof log.createdAt === 'number' ? log.createdAt : undefined
		},
		stockQuantity: body.stockQuantity as number | null
	};
}

async function confirmSupplementLogMutation(
	mutation: PendingMutation,
	result: SupplementLogSyncResult,
	userId: string
): Promise<SupplementLogSyncResult> {
	const clientLogId = typeof mutation.payload.clientLogId === 'string'
		? mutation.payload.clientLogId
		: null;
	let effectiveStock = result.stockQuantity;
	await offlineDb.transaction(
		'rw',
		offlineDb.pendingMutations,
		offlineDb.supplementLogs,
		offlineDb.supplements,
		async () => {
			const laterPendingAmount = (await offlineDb.pendingMutations
				.where('type')
				.equals('create_supplement_log')
				.toArray())
				.filter(entry =>
					entry.id !== mutation.id &&
					entry.userId === userId &&
					entry.payload.supplementId === result.log.supplementId
				)
				.reduce((sum, entry) => sum + (typeof entry.payload.amount === 'number' ? entry.payload.amount : 0), 0);
			effectiveStock = result.stockQuantity == null
				? null
				: Math.max(0, result.stockQuantity - laterPendingAmount);
			if (clientLogId && clientLogId !== result.log.id) {
				await offlineDb.supplementLogs.delete(clientLogId);
			}
			await offlineDb.supplementLogs.put({ ...result.log, userId, localConfirmedAt: Date.now() });
			await offlineDb.supplements.update(result.log.supplementId, {
				stockQuantity: effectiveStock,
				localStockUpdatedAt: Date.now()
			});
			if (mutation.id !== undefined) await offlineDb.pendingMutations.delete(mutation.id);
		}
	);
	const effectiveResult = { ...result, stockQuantity: effectiveStock };
	for (const handler of supplementLogSyncHandlers) handler(effectiveResult);
	return effectiveResult;
}

export function generateClientId(): string {
	const bytes = new Uint8Array(12);
	crypto.getRandomValues(bytes);
	return btoa(String.fromCharCode(...bytes))
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
		.replace(/=/g, '');
}

// Fetch mit hartem Abort-Timeout. iOS-PWA-Resume hat oft 5-10 s, in denen der
// Netz-Stack noch eingefroren ist und ein fetch() einfach hängenbleibt — ohne
// Timeout würde der Aufrufer ewig warten und nichts in die Queue stellen.
const DEFAULT_TIMEOUT_MS = 6000;

export async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<Response> {
	const ctrl = new AbortController();
	const t = setTimeout(() => ctrl.abort(), timeoutMs);
	try {
		return await fetch(url, { ...init, signal: ctrl.signal });
	} finally {
		clearTimeout(t);
	}
}

async function apiFetch(url: string, options?: RequestInit, userId = drainingUserId ?? activeUserId) {
	const res = await fetchWithTimeout(url, {
		...options,
		headers: { 'Content-Type': 'application/json', ...(userId ? { 'X-Groly-User': userId } : {}), ...(options?.headers ?? {}) }
	});
	if (!res.ok) {
		const err = new Error(`API error: ${res.status}`) as Error & { status: number };
		err.status = res.status;
		throw err;
	}
	return res.json();
}

function belongsToActiveUser(mutation: PendingMutation): boolean {
	// Legacy ownership is migrated once from the recorded old account. Unknown
	// owners remain stored and must never be replayed under the next account.
	return mutation.userId !== undefined && mutation.userId === activeUserId;
}

async function countActivePendingMutations(): Promise<number> {
	if (!activeUserId) return 0;
	const pending = await offlineDb.pendingMutations.toArray();
	return pending.filter(belongsToActiveUser).length;
}

async function addPendingMutation(mutation: Omit<PendingMutation, 'id'>): Promise<void> {
	await offlineDb.pendingMutations.add({
		...mutation,
		...(mutation.userId ? {} : activeUserId ? { userId: activeUserId } : {})
	});
	networkStore.setPending(await countActivePendingMutations());
}

type SettingsMutationPayload = {
	settings: UserSettingsPatch;
	settingsRevision: number;
	generation: number;
};

type SettingsServerState = {
	settings: UserSettings;
	settingsRevision: number;
};

function readSettingsMutationPayload(mutation: PendingMutation): SettingsMutationPayload | null {
	const settings = sanitizeUserSettingsPatch(mutation.payload.settings);
	const settingsRevision = mutation.payload.settingsRevision;
	const generation = mutation.payload.generation;
	if (
		!settings ||
		!Number.isSafeInteger(settingsRevision) || (settingsRevision as number) < 0 ||
		!Number.isSafeInteger(generation) || (generation as number) < 1
	) return null;
	return {
		settings,
		settingsRevision: settingsRevision as number,
		generation: generation as number
	};
}

function readSettingsServerState(value: unknown): SettingsServerState | null {
	if (typeof value !== 'object' || value === null) return null;
	const body = value as Record<string, unknown>;
	const settings = sanitizeUserSettingsPatch(body.settings);
	if (!settings || !Number.isSafeInteger(body.settingsRevision) || (body.settingsRevision as number) < 0) return null;
	return { settings: settings as UserSettings, settingsRevision: body.settingsRevision as number };
}

async function reconcileSettingsMutation(
	mutationId: number,
	userId: string,
	sentGeneration: number,
	serverState: SettingsServerState,
	sentPatchApplied: boolean
): Promise<boolean> {
	let remainsPending = false;
	await offlineDb.transaction('rw', offlineDb.pendingMutations, offlineDb.userSettings, async () => {
		const latest = await offlineDb.pendingMutations.get(mutationId);
		if (!latest) {
			await writeUserSettingsCache({
				userId,
				settings: serverState.settings as Record<string, unknown>,
				revision: serverState.settingsRevision,
				updatedAt: Date.now()
			});
			return;
		}
		const latestPayload = readSettingsMutationPayload(latest);
		if (!latestPayload) throw Object.assign(new Error('Invalid settings mutation'), { status: 400 });
		if (latestPayload.generation === sentGeneration && sentPatchApplied) {
			await offlineDb.pendingMutations.delete(mutationId);
			await writeUserSettingsCache({
				userId,
				settings: serverState.settings as Record<string, unknown>,
				revision: serverState.settingsRevision,
				updatedAt: Date.now()
			});
			return;
		}

		remainsPending = true;
		await offlineDb.pendingMutations.update(mutationId, {
			payload: {
				settings: latestPayload.settings,
				settingsRevision: serverState.settingsRevision,
				generation: latestPayload.generation
			}
		});
		await writeUserSettingsCache({
			userId,
			settings: applyUserSettingsPatch(serverState.settings, latestPayload.settings) as Record<string, unknown>,
			revision: serverState.settingsRevision,
			updatedAt: Date.now()
		});
	});
	return remainsPending;
}

async function syncPendingUserSettings(mutation: PendingMutation, userId: string): Promise<void> {
	if (mutation.id === undefined) return;
	for (let attempt = 0; attempt < 6; attempt++) {
		if (activeUserId !== userId) return;
		const latest = await offlineDb.pendingMutations.get(mutation.id);
		if (!latest || latest.userId !== userId) return;
		const payload = readSettingsMutationPayload(latest);
		if (!payload) throw Object.assign(new Error('Invalid settings mutation'), { status: 400 });

		const response = await fetchWithTimeout('/api/users/me', {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json', 'X-Groly-User': userId },
			body: JSON.stringify({ settings: payload.settings, settingsRevision: payload.settingsRevision })
		});
		let responseBody: unknown = null;
		try { responseBody = await response.json(); } catch {}
		const serverState = readSettingsServerState(responseBody);

		if (response.status === 409 && serverState) {
			const alreadyApplied = userSettingsPatchMatches(serverState.settings, payload.settings);
			const remains = await reconcileSettingsMutation(
				mutation.id,
				userId,
				payload.generation,
				serverState,
				alreadyApplied
			);
			if (!remains) return;
			continue;
		}
		if (!response.ok) {
			const err = new Error(`API error: ${response.status}`) as Error & { status: number };
			err.status = response.status;
			throw err;
		}
		if (!serverState) throw Object.assign(new Error('Invalid settings response'), { status: 502 });
		const remains = await reconcileSettingsMutation(
			mutation.id,
			userId,
			payload.generation,
			serverState,
			true
		);
		if (!remains) return;
	}
}

async function confirmItemWrite(mutation: PendingMutation, response: Record<string, unknown>, userId: string) {
	await offlineDb.transaction('rw', offlineDb.pendingMutations, offlineDb.items, offlineDb.accountItems, async () => {
		const later = (await offlineDb.pendingMutations.toArray()).filter(entry =>
			entry.id! > mutation.id! && (entry.type === 'update_item' || entry.type === 'move_item') &&
			entry.userId === userId && entry.payload.id === mutation.payload.id
		);
		const revision = response.updatedAt;
		if (typeof revision !== 'number' && later.length) throw Object.assign(new Error('Missing item revision'), { status: 502 });
		if (typeof revision === 'number') {
			// Rebase only descendants of our confirmed write. Genuine remote
			// conflicts still use the server's existing 409 policy.
			for (const entry of later) await offlineDb.pendingMutations.update(entry.id!, { payload: { ...entry.payload, clientUpdatedAt: revision } });
			const canonical: Partial<OfflineItem> = { updatedAt: revision, localConfirmedAt: Date.now() };
			if ('sectionId' in response && !later.some(entry => 'sectionId' in entry.payload)) {
				canonical.sectionId = response.sectionId as OfflineItem['sectionId'];
			}
			if ('checklistNote' in response && !later.some(entry => 'checklistNote' in entry.payload)) {
				canonical.checklistNote = response.checklistNote as OfflineItem['checklistNote'];
			}
			if ('remindAt' in response && !later.some(entry => 'remindAt' in entry.payload || entry.payload.isChecked === true)) {
				canonical.remindAt = response.remindAt as OfflineItem['remindAt'];
				canonical.reminderStatus = response.reminderStatus as OfflineItem['reminderStatus'];
			}
			const deletion = await offlineDb.pendingMutations.where('type').equals('delete_item')
				.filter(entry => entry.userId === userId && entry.payload.id === mutation.payload.id && !!entry.payload.undoUntil).first();
			if (deletion) await offlineDb.pendingMutations.update(deletion.id!, { payload: { ...deletion.payload, canonical } });
			await offlineDb.items.update(mutation.payload.id as string, { ...canonical, cacheUserId: userId });
			await offlineDb.accountItems.update([userId, mutation.payload.id as string], canonical);
		}
		await offlineDb.pendingMutations.delete(mutation.id!);
	});
}

async function syncItemUpdate(mutation: PendingMutation, userId: string) {
	const response = await fetchWithTimeout(`/api/items/${mutation.payload.id}`, {
		method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Groly-User': userId }, body: JSON.stringify(mutation.payload)
	});
	const body = await response.json();
	if (response.status === 409 && body.current && typeof body.current.updatedAt === 'number') {
		// A previous attempt may have reached the server but lost its response.
		// Acknowledge only an already-applied patch; different remote values still
		// follow the normal conflict policy, without an unconditional overwrite.
		const keys = ['name', 'quantityInfo', 'categoryOverride', 'isChecked', 'sectionId', 'remindAt'].filter(key => key in mutation.payload);
		if (body.current.listId === mutation.payload.listId && keys.length && keys.every(key => body.current[key] === mutation.payload[key])) {
			await confirmItemWrite(mutation, body.current, userId);
			if ('sectionId' in body.current) dispatch({ type: 'checklist_refreshed', listId: mutation.payload.listId });
			return;
		}
	}
	if (!response.ok) throw Object.assign(new Error(`API error: ${response.status}`), { status: response.status });
	await confirmItemWrite(mutation, body, userId);
	if ('sectionId' in body) dispatch({ type: 'checklist_refreshed', listId: mutation.payload.listId });
}

type MoveItemPayload = {
	id: string;
	listId: string;
	targetListId: string;
	clientUpdatedAt: number;
	changes: ItemMoveChanges;
	wasChecked: boolean;
};

function movePayload(mutation: PendingMutation): MoveItemPayload {
	return mutation.payload as MoveItemPayload;
}

async function syncItemMove(mutation: PendingMutation, userId: string) {
	const { id, listId, targetListId, clientUpdatedAt, changes } = movePayload(mutation);
	const response = await fetchWithTimeout(`/api/items/${id}/move`, {
		method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Groly-User': userId },
		body: JSON.stringify({ listId, targetListId, clientUpdatedAt, changes })
	});
	const result: { item?: OfflineItem | null; lists?: ItemMoveListCounts[]; reason?: ItemMoveFailure } = await response.json();
	const reason = result.reason;
	if (response.ok ? result.item?.id !== id || result.item?.listId !== targetListId || !Array.isArray(result.lists)
		: !reason || !['source_unavailable', 'target_unavailable', 'item_changed', 'invalid_move'].includes(reason)) {
		throw new Error(`Unexpected item move response: ${response.status}`);
	}
	const settled = await offlineDb.transaction('rw', [offlineDb.pendingMutations, offlineDb.accountItems, offlineDb.items,
		offlineDb.accountLists, offlineDb.lists], async () => {
		if (!(await offlineDb.pendingMutations.get(mutation.id!))) return false;
		const later = (await offlineDb.pendingMutations.orderBy('id').toArray()).filter(entry =>
			entry.id! > mutation.id! && entry.userId === userId && entry.payload.id === id &&
			(entry.type === 'update_item' || entry.type === 'move_item' || entry.type === 'delete_item'));
		let current = result.item ?? null;
		if (response.ok && current) {
			const revision = current.updatedAt;
			for (const entry of later) {
				if (entry.type !== 'delete_item') await offlineDb.pendingMutations.update(entry.id!, { payload: { ...entry.payload, clientUpdatedAt: revision } });
				current = entry.type === 'delete_item' || !current ? null : applyPendingItemChange(current, entry);
			}
		} else {
			// These actions were made against the optimistic destination. They cannot
			// be replayed against the original list after a rejected move.
			await offlineDb.pendingMutations.bulkDelete(later.map(entry => entry.id!));
		}
		const legacy = await offlineDb.items.get(id);
		if (current) {
			const row = { ...current, cacheUserId: userId, localConfirmedAt: Date.now() };
			await offlineDb.accountItems.put(row);
			if (!legacy || cachedForUser(legacy, userId)) await offlineDb.items.put(row);
		} else {
			await offlineDb.accountItems.delete([userId, id]);
			if (legacy && cachedForUser(legacy, userId)) await offlineDb.items.delete(id);
		}
		for (const { id: listId, ...counts } of result.lists ?? []) {
			const list = await offlineDb.accountLists.get([userId, listId]);
			if (!list || list.kind === 'checklist' || list.updatedAt > counts.updatedAt) continue;
			const patch = { ...counts, moveCountsConfirmedAt: Date.now() };
			await offlineDb.accountLists.update([userId, listId], patch);
			const legacyList = await offlineDb.lists.get(listId);
			if (legacyList && cachedForUser(legacyList, userId)) await offlineDb.lists.update(listId, patch);
		}
		await offlineDb.pendingMutations.delete(mutation.id!);
		return true;
	});
	if (settled && activeUserId === userId) dispatch({ type: 'item_move_changed', userId, id, listId, targetListId,
		currentListId: result.item?.listId, reason });
}

async function confirmFavoriteWrite(mutation: PendingMutation, userId: string) {
	await offlineDb.transaction('rw', offlineDb.userSettings, offlineDb.pendingMutations, async () => {
		const timestamp = Date.now();
		await offlineDb.userSettings.update(userId, mutation.payload.kind === 'checklist'
			? { checklistFavoritesUpdatedAt: timestamp } : { favoritesUpdatedAt: timestamp });
		await offlineDb.pendingMutations.delete(mutation.id!);
	});
}

async function runPendingMutations(userId: string) {
	await accountReady;
	const pending = (await offlineDb.pendingMutations.orderBy('id').toArray())
		.filter(mutation => mutation.userId === userId);
	for (const snapshot of pending) {
		if (activeUserId !== userId) break;
		const mutation = await offlineDb.pendingMutations.get(snapshot.id!);
		if (!mutation || activeUserId !== userId) continue;
		try {
			let mutationManagesItsOwnQueueEntry = false;
			switch (mutation.type) {
				case 'create_list':
					await apiFetch('/api/lists', { method: 'POST', body: JSON.stringify(mutation.payload) });
					break;
				case 'update_list':
					await apiFetch(`/api/lists/${mutation.payload.id}`, { method: 'PUT', body: JSON.stringify(mutation.payload) });
					break;
				case 'delete_list':
					await apiFetch(`/api/lists/${mutation.payload.id}`, { method: 'DELETE' });
					break;
				case 'manage_checklist':
					await apiFetch(`/api/lists/${mutation.payload.listId}/checklist`, { method: 'POST', body: JSON.stringify(mutation.payload) });
					break;
				case 'create_item':
					await confirmItemWrite(mutation, await apiFetch(`/api/lists/${mutation.payload.listId}/items`, { method: 'POST', body: JSON.stringify(mutation.payload) }), userId);
					mutationManagesItsOwnQueueEntry = true;
					break;
				case 'update_item':
					await syncItemUpdate(mutation, userId);
					mutationManagesItsOwnQueueEntry = true;
					break;
				case 'move_item':
					await syncItemMove(mutation, userId);
					mutationManagesItsOwnQueueEntry = true;
					break;
				case 'delete_item':
					if (typeof mutation.payload.undoUntil === 'number' && mutation.payload.undoUntil > Date.now()) {
						setTimeout(() => { if (activeUserId === userId) void drainPendingMutations(); }, mutation.payload.undoUntil - Date.now());
						continue;
					}
					await apiFetch(`/api/items/${mutation.payload.id}${typeof mutation.payload.listId === 'string'
						? `?listId=${encodeURIComponent(mutation.payload.listId)}` : ''}`, { method: 'DELETE' });
					break;
				case 'create_supplement_log':
					{
						const response = await apiFetch('/api/supplement-logs', { method: 'POST', body: JSON.stringify(mutation.payload) });
						const result = readSupplementLogSyncResult(response);
						if (result) {
							mutationManagesItsOwnQueueEntry = true;
							await confirmSupplementLogMutation(mutation, result, userId);
						}
					}
					break;
				case 'delete_supplement_log':
					await apiFetch(`/api/supplement-logs/${mutation.payload.id}`, { method: 'DELETE' });
					break;
				case 'create_water_log':
					await apiFetch('/api/water-logs', { method: 'POST', body: JSON.stringify(mutation.payload) });
					break;
				case 'create_caffeine_log':
					await apiFetch('/api/caffeine-logs', { method: 'POST', body: JSON.stringify(mutation.payload) });
					break;
				case 'create_meditation_log':
					await apiFetch('/api/meditation-logs', { method: 'POST', body: JSON.stringify(mutation.payload) });
					break;
				case 'set_category_preference':
					await apiFetch('/api/category-preferences', { method: 'PUT', body: JSON.stringify(mutation.payload) });
					break;
				case 'delete_category_preference':
					await apiFetch('/api/category-preferences', { method: 'DELETE', body: JSON.stringify(mutation.payload) });
					break;
				case 'set_favorite':
					await apiFetch('/api/favorites', { method: 'POST', body: JSON.stringify(mutation.payload) });
					await confirmFavoriteWrite(mutation, userId);
					mutationManagesItsOwnQueueEntry = true;
					break;
				case 'delete_favorite':
					await apiFetch('/api/favorites', { method: 'DELETE', body: JSON.stringify(mutation.payload) });
					await confirmFavoriteWrite(mutation, userId);
					mutationManagesItsOwnQueueEntry = true;
					break;
				case 'update_user_settings':
					mutationManagesItsOwnQueueEntry = true;
					await syncPendingUserSettings(mutation, userId);
					break;
			}
			if (!mutationManagesItsOwnQueueEntry) await offlineDb.pendingMutations.delete(mutation.id!);
		} catch (e: unknown) {
			const status = (e as { status?: number })?.status;
			const isCategoryPreferenceMutation = mutation.type === 'set_category_preference' || mutation.type === 'delete_category_preference' || mutation.type === 'set_favorite' || mutation.type === 'delete_favorite';
			const isSettingsMutation = mutation.type === 'update_user_settings';
			const checklistItemUpdate = mutation.type === 'update_item' &&
				('remindAt' in mutation.payload || 'sectionId' in mutation.payload || 'checklistNote' in mutation.payload);
			if (status === 404 || status === 409 || status === 403 || (
				status === 400 && (isCategoryPreferenceMutation || isSettingsMutation || checklistItemUpdate || mutation.type === 'manage_checklist' || mutation.payload.kind === 'checklist')
			)) {
				// Diese Endpunkte liefern selbst weder 403, 404 noch 409. Solche Antworten
				// stammen daher typischerweise von einem kalten Proxy/WAF und dürfen eine
				// persönliche Lernregel nicht vernichten. Nur echte 400-Validierungsfehler
				// sind dauerhaft.
				if ((mutation.type === 'set_favorite' || mutation.type === 'delete_favorite') && status !== 400) break;
				if ((isCategoryPreferenceMutation || isSettingsMutation) && status !== 400) continue;
				// Permanenter Fehler – Mutation überspringen (Item gelöscht, Konflikt oder keine Berechtigung)
				// Ausnahme: selbst geloggte Tracker-Einträge NIEMALS wegen 4xx verwerfen.
				// Ein 403/404 ist hier fast immer ein transienter Front-/Proxy-Treffer
				// (z.B. CrowdSec auf den Kaltstart-Request-Burst) — die Create-Endpunkte der
				// App selbst geben gar kein 403 zurück. Verwerfen würde unwiederbringlich
				// Nutzerdaten löschen. Stattdessen behalten und beim nächsten Drain
				// (online / visibilitychange / Öffnen) erneut versuchen; dank clientLogId
				// entstehen dabei keine Duplikate.
				if (
					mutation.type === 'create_supplement_log' ||
					mutation.type === 'create_water_log' ||
					mutation.type === 'create_caffeine_log' ||
					mutation.type === 'create_meditation_log'
				) continue; // in der Queue lassen, nächste Mutation versuchen
				await offlineDb.pendingMutations.delete(mutation.id!);
				if (checklistItemUpdate || mutation.type === 'manage_checklist' || mutation.payload.kind === 'checklist') dispatch({ type: 'checklist_sync_error', listId: mutation.payload.listId });
				continue;
			}
			break; // Netzwerkfehler / Timeout / 5xx — beim nächsten Drain erneut versuchen
		}
	}
	const remaining = await countActivePendingMutations();
	networkStore.setPending(remaining);
}

// Öffentliche Variante für Aufrufer außerhalb (resumeOrchestrator).
export function drainPendingMutations(): Promise<void> {
	if (!activeUserId) return Promise.resolve();
	if (drainPromise) {
		drainAgain = true;
		return drainPromise;
	}
	drainPromise = (async () => {
		do {
			drainAgain = false;
			const userId: string | null = activeUserId;
			if (!userId) return;
			drainingUserId = userId;
			await runPendingMutations(userId);
		} while (activeUserId !== null && (drainAgain || activeUserId !== drainingUserId));
	})().finally(() => {
		drainPromise = null;
		drainingUserId = null;
	});
	return drainPromise;
}

export async function execute<T>(
	onlineAction: () => Promise<T>,
	offlineMutation: Parameters<typeof offlineDb.pendingMutations.add>[0],
	optimisticUpdate: () => void
): Promise<T | null> {
	const userId = activeUserId;
	optimisticUpdate();

	if (networkStore.online) {
		try {
			return await onlineAction();
		} catch {
			// Fallback zu offline queue
		}
	}

	await addPendingMutation({ ...offlineMutation, userId: userId ?? undefined });
	// Sofort versuchen, die Queue zu leeren (z.B. 409-Konflikte bereinigen)
	if (networkStore.online) void drainPendingMutations();
	return null;
}

type CreateItemMutationPayload = ChecklistSectionChoice & {
	id: string;
	listId: string;
	name: string;
	quantityInfo: string;
	categoryOverride: string | null;
	sectionId?: string | null;
	checklistNote?: string | null;
	kind?: ListKind;
};

async function touchCachedList(userId: string, listId: string) {
	const list = await offlineDb.accountLists.get([userId, listId]);
	const updatedAt = Math.max(list?.updatedAt ?? 0, Math.floor(Date.now() / 1000));
	if (list) await offlineDb.accountLists.update([userId, listId], { updatedAt });
	const legacy = await offlineDb.lists.get(listId);
	if (legacy && cachedForUser(legacy, userId)) await offlineDb.lists.update(listId, { updatedAt });
}

function applyPendingChecklistSettings<T extends OfflineList>(list: T, payload: Record<string, unknown>): T {
	if (payload.action === 'updateSections') {
		return { ...list, checklistSections: payload.checklistSections as ChecklistSettings['checklistSections'],
			defaultSectionId: payload.defaultSectionId as ChecklistSettings['defaultSectionId'] };
	}
	let sections = list.checklistSections ?? [];
	if (payload.action === 'orderSections') sections = orderChecklistRows(sections, payload.ids as string[]);
	const section = payload.newSection as ChecklistSectionChoice['newSection'];
	if (section && !sections.some(row => row.id === section.id)) sections = [...sections, section];
	return { ...list, checklistSections: sections, defaultSectionId: (payload.setDefault || payload.action === 'setDefault') ? payload.sectionId as string | null : list.defaultSectionId };
}

export async function queueChecklistSections(userId: string, listId: string, settings: ChecklistSettings) {
	await offlineDb.transaction('rw', [offlineDb.items, offlineDb.accountItems, offlineDb.lists, offlineDb.accountLists, offlineDb.pendingMutations], async () => {
		const list = await offlineDb.accountLists.get([userId, listId]);
		if (list?.ownerId !== userId || list.kind !== 'checklist') throw new Error('Local checklist missing');
		await touchCachedList(userId, listId);
		await offlineDb.accountLists.update([userId, listId], settings);
		await offlineDb.lists.update(listId, settings);
		const sectionIds = new Set(settings.checklistSections.map(section => section.id));
		const entries = await offlineDb.accountItems.where('[cacheUserId+listId]').equals([userId, listId]).toArray();
		const changed = entries.flatMap(entry => {
			const next = clearMissingChecklistSection(entry, sectionIds);
			return next === entry ? [] : [next];
		});
		await offlineDb.accountItems.bulkPut(changed);
		await offlineDb.items.bulkPut(changed);
		await offlineDb.pendingMutations.add({ type: 'manage_checklist', userId, createdAt: Date.now(),
			payload: { listId, action: 'updateSections', ...settings } });
	});
	if (activeUserId === userId) {
		networkStore.setPending(await countActivePendingMutations());
		if (networkStore.online) void drainPendingMutations();
	}
}

export async function setChecklistDefault(userId: string, listId: string, sectionId: string | null) {
	await offlineDb.transaction('rw', offlineDb.lists, offlineDb.accountLists, offlineDb.pendingMutations, async () => {
		const list = await offlineDb.accountLists.get([userId, listId]);
		if (list?.ownerId !== userId || list.kind !== 'checklist' ||
			(sectionId !== null && !list.checklistSections?.some(section => section.id === sectionId))) {
			throw new Error('Invalid checklist default');
		}
		await offlineDb.accountLists.update([userId, listId], { defaultSectionId: sectionId });
		await offlineDb.lists.update(listId, { defaultSectionId: sectionId });
		await offlineDb.pendingMutations.add({ type: 'manage_checklist', userId, createdAt: Date.now(),
			payload: { listId, action: 'setDefault', sectionId } });
	});
	if (activeUserId === userId) {
		networkStore.setPending(await countActivePendingMutations());
		if (networkStore.online) void drainPendingMutations();
	}
}

export async function queueChecklistOrder(userId: string, listId: string, ids: string[], sectionId?: string | null) {
	const payload = { listId, ids, sectionId, action: sectionId === undefined ? 'orderSections' : 'orderEntries' };
	await offlineDb.transaction('rw', [offlineDb.items, offlineDb.accountItems, offlineDb.lists, offlineDb.accountLists, offlineDb.pendingMutations], async () => {
		if (sectionId === undefined) {
			const list = await offlineDb.accountLists.get([userId, listId]);
			if (!list) throw new Error('Local checklist missing');
			const changes = { checklistSections: orderChecklistRows(list.checklistSections ?? [], ids) };
			await offlineDb.accountLists.update([userId, listId], changes);
			await offlineDb.lists.update(listId, changes);
		} else {
			for (const [position, id] of ids.entries()) {
				await offlineDb.accountItems.update([userId, id], { checklistPosition: position });
				await offlineDb.items.update(id, { checklistPosition: position });
			}
		}
		await offlineDb.pendingMutations.add({ type: 'manage_checklist', userId, createdAt: Date.now(), payload });
	});
	if (activeUserId === userId) {
		networkStore.setPending(await countActivePendingMutations());
		if (networkStore.online) void drainPendingMutations();
	}
}

/**
 * Item creation is local-first: the visible item and its mutation are committed
 * in one IndexedDB transaction before server sync starts. This removes the data
 * loss window between an optimistic UI update and a failed/aborted network call.
 */
export async function queueItemCreate(
	userId: string,
	item: OfflineItem,
	payload: CreateItemMutationPayload
): Promise<void> {
	await offlineDb.transaction('rw', offlineDb.items, offlineDb.accountItems, offlineDb.pendingMutations, offlineDb.lists, offlineDb.accountLists, async () => {
		await touchCachedList(userId, item.listId);
		if (payload.newSection || payload.setDefault) {
			const list = await offlineDb.accountLists.get([userId, item.listId]);
			if (!list) throw new Error('Local checklist missing');
			const patch = applyPendingChecklistSettings(list, payload);
			await offlineDb.accountLists.put(patch);
			await offlineDb.lists.put(patch);
		}
		await offlineDb.items.put({ ...item, cacheUserId: userId });
		await offlineDb.accountItems.put({ ...item, cacheUserId: userId });
		await offlineDb.pendingMutations.add({
			type: 'create_item',
			userId,
			payload,
			createdAt: Date.now()
		});
	});

	if (activeUserId !== userId) return;
	networkStore.setPending(await countActivePendingMutations());
	if (networkStore.online) void drainPendingMutations();
}

export async function getPendingCreateItems(userId: string, listId: string, requestStartedAt = Infinity): Promise<OfflineItem[]> {
	const pending = await offlineDb.pendingMutations.where('type').anyOf('create_item', 'move_item').filter(mutation =>
		mutation.userId === userId && (mutation.type === 'move_item' ? mutation.payload.targetListId : mutation.payload.listId) === listId
	).toArray();
	const pendingIds = new Set(pending.map(mutation => mutation.payload.id));
	return (await offlineDb.accountItems.where('[cacheUserId+listId]').equals([userId, listId]).toArray()).filter(item =>
		cachedForUser(item, userId) && (pendingIds.has(item.id) || (item.localConfirmedAt !== undefined && item.localConfirmedAt >= requestStartedAt))
	);
}

export async function queueItemMove(userId: string, id: string, listId: string, targetListId: string,
	changes: ItemMoveChanges, clientUpdatedAt: number) {
	await accountReady;
	if (activeUserId !== userId) throw new Error('Active account changed');
	await offlineDb.transaction('rw', [offlineDb.items, offlineDb.accountItems, offlineDb.pendingMutations, offlineDb.accountLists], async () => {
		const [source, target] = await offlineDb.accountLists.bulkGet([[userId, listId], [userId, targetListId]]);
		const item = await offlineDb.accountItems.get([userId, id]);
		if (item?.listId !== listId || listId === targetListId || !canWriteShoppingList(source, userId) || !canWriteShoppingList(target, userId)) {
			throw new Error('Cannot move item between these lists');
		}
		const payload: MoveItemPayload = { id, listId, targetListId, changes, clientUpdatedAt, wasChecked: item.isChecked };
		const mutation: PendingMutation = { type: 'move_item', userId, payload, createdAt: Date.now() };
		const moved = { ...applyPendingItemChange(item, mutation), cacheUserId: userId };
		await offlineDb.accountItems.put(moved);
		const legacy = await offlineDb.items.get(id);
		if (!legacy || cachedForUser(legacy, userId)) await offlineDb.items.put(moved);
		await offlineDb.pendingMutations.add(mutation);
	});
	if (activeUserId !== userId) return;
	dispatch({ type: 'item_move_changed', userId, id, listId, targetListId });
	networkStore.setPending(await countActivePendingMutations());
	if (networkStore.online) void drainPendingMutations();
}

export async function queueItemUpdate(userId: string, id: string, changes: Partial<OfflineItem>): Promise<void> {
	await offlineDb.transaction('rw', offlineDb.items, offlineDb.accountItems, offlineDb.pendingMutations, offlineDb.lists, offlineDb.accountLists, async () => {
		const item = await offlineDb.accountItems.get([userId, id]) ?? await offlineDb.items.get(id);
		if (!item) throw new Error('Local item missing');
		if (item.cacheUserId && item.cacheUserId !== userId) throw new Error('Local item belongs to another account');
		await touchCachedList(userId, item.listId);
		const { updatedAt: _updatedAt, id: _id, listId: _listId, reminderStatus: _reminderStatus, ...payload } = changes;
		const patch = { ...payload, ...(_reminderStatus !== undefined ? { reminderStatus: _reminderStatus } : {}) };
		await offlineDb.items.update(id, { ...patch, cacheUserId: userId });
		await offlineDb.accountItems.put({ ...item, ...patch, cacheUserId: userId });
		await offlineDb.pendingMutations.add({ type: 'update_item', userId, payload: { ...payload, id, listId: item.listId, clientUpdatedAt: item.updatedAt }, createdAt: Date.now() });
	});
	if (activeUserId !== userId) return;
	networkStore.setPending(await countActivePendingMutations());
	if (networkStore.online) void drainPendingMutations();
}

export async function resetChecklist(userId: string, listId: string): Promise<void> {
	await accountReady;
	if (activeUserId !== userId) throw new Error('Active account changed');
	const pendingUpdate = () => offlineDb.pendingMutations.where('type').equals('update_item')
		.filter(entry => entry.userId === userId && entry.payload.listId === listId).first();
	// Apply earlier item changes before the bulk reset can advance their server revisions.
	if (await pendingUpdate()) {
		await drainPendingMutations();
		if (await pendingUpdate()) throw new Error('Checklist changes are still pending');
	}
	if (activeUserId !== userId) throw new Error('Active account changed');
	await apiFetch(`/api/lists/${listId}/checklist`, {
		method: 'POST',
		body: JSON.stringify({ action: 'reset' })
	}, userId);
}

export async function queueItemDelete(userId: string, id: string): Promise<void> {
	await queueItemDeletes(userId, [id]);
}

export async function queueItemDeletes(userId: string, ids: string[], undoUntil?: number, checklistId?: string) {
	await offlineDb.transaction('rw', [offlineDb.items, offlineDb.accountItems, offlineDb.pendingMutations, offlineDb.lists, offlineDb.accountLists], async () => {
		const lists = new Set<string>();
		for (const id of ids) {
			const item = await offlineDb.accountItems.get([userId, id]) ?? await offlineDb.items.get(id);
			if (item?.cacheUserId && item.cacheUserId !== userId) throw new Error('Local item belongs to another account');
			if (checklistId && item && item.listId !== checklistId) throw new Error('Item belongs to another list');
			if (item) lists.add(item.listId);
			await offlineDb.items.delete(id);
			await offlineDb.accountItems.delete([userId, id]);
			if (!checklistId || undoUntil) {
				await offlineDb.pendingMutations.add({ type: 'delete_item', userId, payload: { id, listId: item?.listId, undoUntil }, createdAt: Date.now() });
			}
		}
		if (checklistId && !undoUntil) {
			await offlineDb.pendingMutations.add({ type: 'manage_checklist', userId,
				payload: { listId: checklistId, action: 'deleteEntries', ids }, createdAt: Date.now() });
		}
		for (const id of lists) await touchCachedList(userId, id);
	});
	if (activeUserId !== userId) return;
	networkStore.setPending(await countActivePendingMutations());
	if (networkStore.online) void drainPendingMutations();
}

export async function undoChecklistDelete(userId: string, item: OfflineItem) {
	const restored = await offlineDb.transaction('rw', offlineDb.pendingMutations, offlineDb.accountItems, offlineDb.items, async () => {
		const mutation = await offlineDb.pendingMutations.where('type').equals('delete_item')
			.filter(row => row.userId === userId && row.payload.id === item.id && Number(row.payload.undoUntil) > Date.now()).first();
		if (!mutation) return false;
		await offlineDb.pendingMutations.delete(mutation.id!);
		const restored = { ...item, ...(mutation.payload.canonical as Partial<OfflineItem>), cacheUserId: userId };
		await offlineDb.accountItems.put(restored);
		await offlineDb.items.put(restored);
		return true;
	});
	if (activeUserId === userId) networkStore.setPending(await countActivePendingMutations());
	return restored;
}

async function writeUserSettingsCache(row: OfflineUserSettings): Promise<void> {
	await offlineDb.transaction('rw', offlineDb.userSettings, async () => {
		await offlineDb.userSettings.put({ ...(await offlineDb.userSettings.get(row.userId)), ...row });
	});
}

export async function getOfflineFavorites(userId: string, kind: ListKind = 'shopping'): Promise<OfflineFavorite[] | null> {
	const row = await offlineDb.userSettings.get(userId);
	return (kind === 'checklist' ? row?.checklistFavorites : row?.favorites) ?? null;
}

function applyFavorite(favorites: OfflineFavorite[], favorite: OfflineFavorite & { previousName?: string }, remove: boolean): OfflineFavorite[] {
	const rest = favorites.filter(entry => entry.name !== favorite.name && entry.name !== favorite.previousName);
	const { previousName, ...value } = favorite;
	return remove ? rest : [value, ...rest];
}

export async function cacheFavorites(userId: string, favorites: OfflineFavorite[], requestStartedAt = Date.now(), kind: ListKind = 'shopping'): Promise<OfflineFavorite[]> {
	return offlineDb.transaction('rw', offlineDb.userSettings, offlineDb.pendingMutations, async () => {
		const row = (await offlineDb.userSettings.get(userId)) ?? { userId, settings: {}, revision: 0, updatedAt: Date.now() };
		const key = kind === 'checklist' ? 'checklistFavorites' : 'favorites';
		const updatedAt = kind === 'checklist' ? row.checklistFavoritesUpdatedAt : row.favoritesUpdatedAt;
		const cached = row[key];
		if (updatedAt !== undefined && updatedAt >= requestStartedAt && cached) favorites = cached;
		let effective = favorites.map(({ name, quantityInfo, categoryOverride }) => ({ name, quantityInfo, categoryOverride }));
		for (const mutation of await offlineDb.pendingMutations.orderBy('id').toArray()) {
			if (mutation.userId !== userId || !['set_favorite', 'delete_favorite'].includes(mutation.type) || (mutation.payload.kind ?? 'shopping') !== kind) continue;
			const { name, quantityInfo, categoryOverride, previousName } = mutation.payload as unknown as OfflineFavorite & { previousName?: string };
			effective = applyFavorite(effective, { name, quantityInfo, categoryOverride, previousName }, mutation.type === 'delete_favorite');
		}
		await offlineDb.userSettings.put({ ...row, [key]: effective });
		return effective;
	});
}

export async function setFavoriteOffline(userId: string, favorite: OfflineFavorite, remove = false, previousName?: string, kind: ListKind = 'shopping'): Promise<OfflineFavorite[]> {
	const plain = { name: favorite.name.trim(), quantityInfo: favorite.quantityInfo, categoryOverride: favorite.categoryOverride, ...(previousName && previousName !== favorite.name.trim() ? { previousName } : {}) };
	const favorites = await offlineDb.transaction('rw', offlineDb.userSettings, offlineDb.pendingMutations, async () => {
		const row = (await offlineDb.userSettings.get(userId)) ?? { userId, settings: {}, revision: 0, updatedAt: Date.now() };
		const key = kind === 'checklist' ? 'checklistFavorites' : 'favorites';
		const dateKey = kind === 'checklist' ? 'checklistFavoritesUpdatedAt' : 'favoritesUpdatedAt';
		const effective = applyFavorite(row[key] ?? [], plain, remove);
		await offlineDb.userSettings.put({ ...row, [key]: effective, [dateKey]: Date.now() });
		await offlineDb.pendingMutations.add({ userId, type: remove ? 'delete_favorite' : 'set_favorite',
			payload: kind === 'checklist' ? { ...plain, kind } : plain, createdAt: Date.now() });
		return effective;
	});
	if (activeUserId === userId) {
		networkStore.setPending(await countActivePendingMutations());
		if (networkStore.online) void drainPendingMutations();
	}
	return favorites;
}

// ── Tracker-Logs: optimistisch + idempotent ────────────────────────────────────
//
// Einheitlicher Pfad für alle vier Logger (Supplement, Wasser, Koffein, Meditation).
// Reihenfolge bewusst so:
//   1. clientLogId generieren (Idempotenz-Schlüssel, überlebt Retries)
//   2. lokale IDB-Kopie schreiben (UI sieht den Eintrag sofort)
//   3. Mutation in die Queue legen (Drain übernimmt Server-Sync)
//   4. wenn online: einmal sofort drainen (best-effort)
// Bei Timeout/Netzwerk-Fehler bleibt der Eintrag in der Queue und wird beim
// nächsten Online-Event oder Resume erneut versucht. Dank clientLogId entstehen
// auf dem Server keine Duplikate, falls ein Request doch durchging und nur die
// Antwort verloren ging.

async function enqueueLog(
	type: 'create_supplement_log' | 'create_water_log' | 'create_caffeine_log' | 'create_meditation_log',
	payload: Record<string, unknown>,
	localWrite: (userId: string) => Promise<unknown>
): Promise<void> {
	const userId = activeUserId;
	if (!userId) return;
	await accountReady;
	await localWrite(userId);
	await addPendingMutation({ type, payload, createdAt: Date.now(), userId });
	if (networkStore.online) void drainPendingMutations();
}

export async function logSupplementOffline(args: { supplementId: string; amount: number; loggedAt: number; note: string | null; clientLogId: string }): Promise<void> {
	const userId = activeUserId;
	if (!userId) return;
	await accountReady;
	await offlineDb.transaction(
		'rw',
		offlineDb.supplementLogs,
		offlineDb.supplements,
		offlineDb.pendingMutations,
		async () => {
			await offlineDb.supplementLogs.put({
				id: args.clientLogId,
				userId,
				supplementId: args.supplementId,
				amount: args.amount,
				loggedAt: args.loggedAt,
				note: args.note,
				clientLogId: args.clientLogId
			});
			const supplement = await offlineDb.supplements.get(args.supplementId);
			if (supplement?.stockQuantity != null) {
				const stockDeducted = Math.min(Math.max(0, supplement.stockQuantity), args.amount);
				await offlineDb.supplementLogs.update(args.clientLogId, { stockDeducted });
				await offlineDb.supplements.update(args.supplementId, {
					stockQuantity: Math.max(0, supplement.stockQuantity - args.amount),
					localStockUpdatedAt: Date.now()
				});
			}
			await offlineDb.pendingMutations.add({
				type: 'create_supplement_log',
				payload: {
					supplementId: args.supplementId,
					amount: args.amount,
					loggedAt: args.loggedAt,
					note: args.note,
					clientLogId: args.clientLogId
				},
				createdAt: Date.now(),
				userId
			});
		}
	);
	networkStore.setPending(await countActivePendingMutations());
	if (networkStore.online) void drainPendingMutations();
}

export async function logWaterOffline(args: { amountMl: number; loggedAt: number; clientLogId: string }): Promise<void> {
	await enqueueLog(
		'create_water_log',
		{ amountMl: args.amountMl, loggedAt: args.loggedAt, clientLogId: args.clientLogId },
		(userId) => offlineDb.waterLogs.put({ cacheUserId: userId, id: args.clientLogId, amountMl: args.amountMl, loggedAt: args.loggedAt, clientLogId: args.clientLogId })
	);
}

export async function logCaffeineOffline(args: { drinkName: string; amountMl: number; caffeineMg: number; loggedAt: number; clientLogId: string }): Promise<void> {
	await enqueueLog(
		'create_caffeine_log',
		{ drinkName: args.drinkName, amountMl: args.amountMl, caffeineMg: args.caffeineMg, loggedAt: args.loggedAt, clientLogId: args.clientLogId },
		(userId) => offlineDb.caffeineLogs.put({ cacheUserId: userId, id: args.clientLogId, drinkName: args.drinkName, amountMl: args.amountMl, caffeineMg: args.caffeineMg, loggedAt: args.loggedAt, clientLogId: args.clientLogId })
	);
}

export async function logMeditationOffline(args: { durationSeconds: number; loggedAt: number; clientLogId: string }): Promise<void> {
	await enqueueLog(
		'create_meditation_log',
		{ durationSeconds: args.durationSeconds, loggedAt: args.loggedAt, clientLogId: args.clientLogId },
		(userId) => offlineDb.meditationLogs.put({ cacheUserId: userId, id: args.clientLogId, durationSeconds: args.durationSeconds, loggedAt: args.loggedAt, clientLogId: args.clientLogId })
	);
}

// Liefert noch-nicht-synchronisierte Log-Mutations zurück, gefiltert auf einen
// Zeitraum. Wird von den Load-Funktionen verwendet, um die Server-Antwort um
// optimistische Pending-Einträge zu ergänzen (sonst würden sie aus der UI
// verschwinden, bis der Queue-Drain den Server informiert hat).
export async function getPendingLogs(
	type: 'create_supplement_log' | 'create_water_log' | 'create_caffeine_log' | 'create_meditation_log',
	from: number,
	to: number
): Promise<Array<Record<string, unknown>>> {
	const muts = await offlineDb.pendingMutations.where('type').equals(type).toArray();
	return muts.filter(belongsToActiveUser)
		.map(m => m.payload)
		.filter(p => {
			const ts = (p as { loggedAt?: number }).loggedAt;
			return typeof ts === 'number' && ts >= from && ts <= to;
		});
}

// ── Persönliche Kategorie-Präferenzen ────────────────────────────────────────

async function sendOrQueueCategoryPreference(
	type: 'set_category_preference' | 'delete_category_preference',
	userId: string,
	payload: { name: string; categoryOverride?: string }
): Promise<void> {
	if (networkStore.online && activeUserId === userId) {
		try {
			await apiFetch('/api/category-preferences', {
				method: type === 'set_category_preference' ? 'PUT' : 'DELETE',
				body: JSON.stringify(payload)
			}, userId);
			return;
		} catch {
			// Antwort verloren oder Server nicht erreichbar: idempotent nachstellen.
		}
	}

	await addPendingMutation({ type, userId, payload, createdAt: Date.now() });
}

export async function setCategoryPreferenceOffline(userId: string, name: string, categoryOverride: string): Promise<void> {
	const normalizedName = normalizeCategoryPreferenceName(name);
	if (!normalizedName || !isValidCategoryKey(categoryOverride)) return;
	await offlineDb.categoryPreferences.put({ userId, normalizedName, categoryOverride, updatedAt: Date.now() });
	await sendOrQueueCategoryPreference('set_category_preference', userId, { name: normalizedName, categoryOverride });
}

export async function deleteCategoryPreferenceOffline(userId: string, name: string): Promise<void> {
	const normalizedName = normalizeCategoryPreferenceName(name);
	if (!normalizedName) return;
	await offlineDb.categoryPreferences.delete([userId, normalizedName]);
	await sendOrQueueCategoryPreference('delete_category_preference', userId, { name: normalizedName });
}

export async function getOfflineCategoryPreferences(userId: string): Promise<Map<string, string>> {
	const rows = await offlineDb.categoryPreferences.where('userId').equals(userId).toArray();
	return new Map(rows.map(row => [row.normalizedName, row.categoryOverride]));
}

export async function getCategoryOverrideForCreate(
	userId: string,
	name: string,
	favoriteOverride?: string | null
): Promise<string | null> {
	return resolveCategoryOverrideForCreate(name, favoriteOverride, await getOfflineCategoryPreferences(userId));
}

export async function refreshCategoryPreferences(userId: string): Promise<void> {
	if (activeUserId !== userId) return;
	await drainPendingMutations();
	const syncStartedAt = Date.now();
	let serverRows: OfflineCategoryPreference[];
	try {
		const response = await fetchWithTimeout('/api/category-preferences', { headers: { 'X-Groly-User': userId } });
		if (!response.ok) return;
		const rows = await response.json() as Array<Partial<OfflineCategoryPreference>>;
		serverRows = rows.flatMap(row =>
			typeof row.normalizedName === 'string' && isValidCategoryKey(row.categoryOverride)
				? [{
					userId,
					normalizedName: normalizeCategoryPreferenceName(row.normalizedName),
					categoryOverride: row.categoryOverride,
					updatedAt: syncStartedAt
				}]
				: []
		).filter(row => row.normalizedName.length > 0);
	} catch {
		return;
	}

	await offlineDb.transaction('rw', offlineDb.categoryPreferences, offlineDb.pendingMutations, async () => {
		const localRows = await offlineDb.categoryPreferences.where('userId').equals(userId).toArray();
		const concurrentRows = localRows.filter(row => row.updatedAt >= syncStartedAt);
		await offlineDb.categoryPreferences.where('userId').equals(userId).delete();
		if (serverRows.length > 0) await offlineDb.categoryPreferences.bulkPut(serverRows);
		if (concurrentRows.length > 0) await offlineDb.categoryPreferences.bulkPut(concurrentRows);

		const pending = (await offlineDb.pendingMutations.orderBy('createdAt').toArray())
			.filter(mutation => mutation.userId === userId && (
				mutation.type === 'set_category_preference' || mutation.type === 'delete_category_preference'
			));
		for (const mutation of pending) {
			const normalizedName = normalizeCategoryPreferenceName(String(mutation.payload.name ?? ''));
			if (!normalizedName) continue;
			if (mutation.type === 'delete_category_preference') {
				await offlineDb.categoryPreferences.delete([userId, normalizedName]);
			} else if (isValidCategoryKey(mutation.payload.categoryOverride)) {
				await offlineDb.categoryPreferences.put({
					userId,
					normalizedName,
					categoryOverride: mutation.payload.categoryOverride,
					updatedAt: Date.now()
				});
			}
		}
	});
}

// ── Benutzereinstellungen: offline + revisionsgeschützt ──────────────────────

async function getPendingSettingsMutations(userId: string): Promise<PendingMutation[]> {
	return (await offlineDb.pendingMutations.where('type').equals('update_user_settings').toArray())
		.filter(mutation => mutation.userId === userId)
		.sort((a, b) => a.createdAt - b.createdAt);
}

export async function queueUserSettingsPatch(
	userId: string,
	patch: UserSettingsPatch,
	effectiveSettings: UserSettings
): Promise<void> {
	const plainPatch = sanitizeUserSettingsPatch(patch);
	const plainEffectiveSettings = sanitizeUserSettingsPatch(effectiveSettings);
	if (!plainPatch || !plainEffectiveSettings) {
		throw new TypeError('User settings must be JSON-serializable');
	}
	await offlineDb.transaction('rw', offlineDb.pendingMutations, offlineDb.userSettings, async () => {
		const existingMutations = await getPendingSettingsMutations(userId);
		const primary = existingMutations[0];
		const cached = await offlineDb.userSettings.get(userId);
		let combined = plainPatch;
		let settingsRevision = cached?.revision ?? 0;
		let generation = 1;

		if (primary) {
			const payload = readSettingsMutationPayload(primary);
			if (payload) {
				combined = combineUserSettingsPatches(payload.settings, plainPatch);
				settingsRevision = payload.settingsRevision;
				generation = payload.generation + 1;
			}
		}

		const payload: Record<string, unknown> = {
			settings: combined,
			settingsRevision,
			generation
		};
		if (primary?.id !== undefined) {
			await offlineDb.pendingMutations.update(primary.id, { payload, createdAt: Date.now() });
			for (const duplicate of existingMutations.slice(1)) {
				if (duplicate.id !== undefined) await offlineDb.pendingMutations.delete(duplicate.id);
			}
		} else {
			await offlineDb.pendingMutations.add({
				type: 'update_user_settings',
				userId,
				payload,
				createdAt: Date.now()
			});
		}

		await writeUserSettingsCache({
			userId,
			settings: plainEffectiveSettings as Record<string, unknown>,
			revision: settingsRevision,
			updatedAt: Date.now()
		});
	});
	if (activeUserId === userId) networkStore.setPending(await countActivePendingMutations());
}

export async function getOfflineUserSettings(userId: string): Promise<OfflineUserSettings | undefined> {
	return offlineDb.userSettings.get(userId);
}

export async function refreshUserSettings(
	userId: string,
	serverSeed: SettingsServerState
): Promise<OfflineUserSettings> {
	const existing = await offlineDb.userSettings.get(userId);
	const seedRevision = Number.isSafeInteger(serverSeed.settingsRevision) && serverSeed.settingsRevision >= 0
		? serverSeed.settingsRevision
		: 0;
	const pendingBeforeSeed = await getPendingSettingsMutations(userId);
	let seededSettings = serverSeed.settings;
	for (const mutation of pendingBeforeSeed) {
		const payload = readSettingsMutationPayload(mutation);
		if (payload) seededSettings = applyUserSettingsPatch(seededSettings, payload.settings);
	}
	if (!existing || seedRevision >= existing.revision) {
		await writeUserSettingsCache({
			userId,
			settings: seededSettings as Record<string, unknown>,
			revision: seedRevision,
			updatedAt: Date.now()
		});
	}

	if (activeUserId === userId) await drainPendingMutations();
	if (activeUserId !== userId) {
		return (await offlineDb.userSettings.get(userId)) ?? {
			userId,
			settings: seededSettings as Record<string, unknown>,
			revision: seedRevision,
			updatedAt: Date.now()
		};
	}

	try {
		const response = await fetchWithTimeout('/api/users/me', { cache: 'no-store', headers: { 'X-Groly-User': userId } });
		if (!response.ok) throw new Error(`API error: ${response.status}`);
		const serverState = readSettingsServerState(await response.json());
		if (!serverState) throw new Error('Invalid settings response');
		let effective = serverState.settings;
		const pending = await getPendingSettingsMutations(userId);
		for (const mutation of pending) {
			const payload = readSettingsMutationPayload(mutation);
			if (payload) effective = applyUserSettingsPatch(effective, payload.settings);
		}
		const row: OfflineUserSettings = {
			userId,
			settings: effective as Record<string, unknown>,
			revision: serverState.settingsRevision,
			updatedAt: Date.now()
		};
		await writeUserSettingsCache(row);
		return row;
	} catch {
		return (await offlineDb.userSettings.get(userId)) ?? {
			userId,
			settings: seededSettings as Record<string, unknown>,
			revision: seedRevision,
			updatedAt: Date.now()
		};
	}
}

// ── Listen-Cache ───────────────────────────────────────────────────────────────

export async function cacheListsData(lists: OfflineList[], userId = activeUserId, replace = false, requestStartedAt = Date.now()) {
	await accountReady;
	if (!userId) return;
	await offlineDb.transaction('rw', offlineDb.lists, offlineDb.accountLists, offlineDb.accountItems, offlineDb.pendingMutations, async () => {
		if (replace) {
			const ids = new Set(lists.map(row => row.id));
			const old = await offlineDb.accountLists.where('cacheUserId').equals(userId).toArray();
			for (const row of old) {
				if (ids.has(row.id)) continue;
				await offlineDb.accountLists.delete([userId, row.id]);
				await offlineDb.accountItems.where('[cacheUserId+listId]').equals([userId, row.id]).delete();
			}
		}
		const mutations = (await offlineDb.pendingMutations.orderBy('id').toArray()).filter(entry => entry.userId === userId);
		const pending = mutations.filter(entry =>
			(entry.payload.action === 'updateSections' || entry.payload.action === 'orderSections' ||
				entry.payload.action === 'setDefault' || entry.payload.newSection || entry.payload.setDefault));
		const pendingMoveLists = new Set(mutations.flatMap(entry => entry.type === 'move_item' ? [entry.payload.listId, entry.payload.targetListId] : []));
		const previous = await offlineDb.accountLists.bulkGet(lists.map(list => [userId, list.id]));
		const rows = lists.map(list => pending.filter(entry => entry.payload.listId === list.id)
			.reduce((row, entry) => applyPendingChecklistSettings(row, entry.payload), list)).map((row, index) => ({
			...row,
			...(previous[index] && (pendingMoveLists.has(row.id) || (previous[index]?.moveCountsConfirmedAt ?? 0) >= requestStartedAt)
				? { openCount: previous[index]!.openCount, totalCount: previous[index]!.totalCount, updatedAt: Math.max(row.updatedAt, previous[index]!.updatedAt) } : {}),
			moveCountsConfirmedAt: previous[index]?.moveCountsConfirmedAt,
			checklistItemsCached: row.checklistItemsCached ?? previous[index]?.checklistItemsCached,
			checklistSections: row.checklistSections?.map(({ id, name }) => ({ id, name })) ?? row.checklistSections,
			cacheUserId: userId
		}));
		await offlineDb.lists.bulkPut(rows);
		await offlineDb.accountLists.bulkPut(rows);
	});
}

export async function cacheListActivity(listId: string, updatedAt: unknown, openDelta: number, totalDelta: number,
	move?: { itemId: string; counts: ItemMoveListCounts }) {
	const userId = activeUserId;
	if (!userId) return;
	await offlineDb.transaction('rw', offlineDb.accountLists, offlineDb.lists, offlineDb.pendingMutations, async () => {
		const list = await offlineDb.accountLists.get([userId, listId]);
		if (!list) return;
		const pending = move ? await offlineDb.pendingMutations.where('type').equals('move_item').filter(entry =>
			entry.userId === userId && (entry.payload.listId === listId || entry.payload.targetListId === listId)).toArray() : [];
		if (pending.some(entry => entry.payload.id === move?.itemId)) return;
		const absolute = move && !pending.length ? move.counts : undefined;
		if (absolute && list.updatedAt > absolute.updatedAt) return;
		const patch = {
			updatedAt: typeof updatedAt === 'number' ? Math.max(list.updatedAt, updatedAt) : list.updatedAt,
			openCount: absolute?.openCount ?? Math.max(0, list.openCount + openDelta),
			totalCount: absolute?.totalCount ?? (list.totalCount === undefined ? undefined : Math.max(0, list.totalCount + totalDelta)),
			...(absolute ? { moveCountsConfirmedAt: Date.now() } : {})
		};
		await offlineDb.accountLists.update([userId, listId], patch);
		const legacy = await offlineDb.lists.get(listId);
		if (legacy && cachedForUser(legacy, userId)) await offlineDb.lists.update(listId, patch);
	});
}

export async function getOfflineLists(): Promise<OfflineList[]> {
	const userId = activeUserId;
	if (!userId) return [];
	return scopedRows(() => offlineDb.transaction('r', offlineDb.accountLists, offlineDb.accountItems, offlineDb.pendingMutations, async () => {
		const rows = await offlineDb.accountLists.where('cacheUserId').equals(userId).toArray();
		const moves = await offlineDb.pendingMutations.where('type').equals('move_item').filter(entry => entry.userId === userId).toArray();
		return Promise.all(rows.map(async row => {
			if (row.kind !== 'checklist' && moves.length) {
				let { openCount, totalCount, updatedAt } = row;
				for (const move of moves) {
					const { listId, targetListId, wasChecked } = movePayload(move);
					const delta = listId === row.id ? -1 : targetListId === row.id ? 1 : 0;
					if (!delta) continue;
					if (!wasChecked) openCount += delta;
					if (totalCount !== undefined) totalCount += delta;
					updatedAt = Math.max(updatedAt, Math.floor(move.createdAt / 1000));
				}
				return { ...row, openCount: Math.max(0, openCount), totalCount: totalCount === undefined ? undefined : Math.max(0, totalCount), updatedAt };
			}
			if (row.kind !== 'checklist' || !row.checklistItemsCached) return row;
			const entries = await offlineDb.accountItems.where('[cacheUserId+listId]').equals([userId, row.id]).toArray();
			return { ...row, totalCount: entries.length, openCount: entries.filter(entry => !entry.isChecked).length };
		}));
	}), userId);
}

function applyPendingItemChange<T extends OfflineItem>(item: T, mutation: PendingMutation): T {
	if (mutation.type === 'move_item') {
		const { changes, targetListId } = movePayload(mutation);
		return { ...item, ...changes, listId: targetListId };
	}
	const { payload } = mutation;
	const merged = { ...item };
	if ('sectionId' in payload && payload.sectionId !== merged.sectionId) merged.checklistPosition = null;
	for (const key of ['name', 'quantityInfo', 'categoryOverride', 'isChecked', 'checkedAt', 'sectionId', 'checklistNote', 'remindAt'] as const) {
		if (key in payload) Object.assign(merged, { [key]: payload[key] });
	}
	if ('remindAt' in payload) Object.assign(merged, { reminderStatus: payload.remindAt ? 'syncing' : null });
	if (payload.isChecked === true && (merged.remindAt !== undefined || 'sectionId' in payload)) {
		Object.assign(merged, { remindAt: null, reminderStatus: null });
	}
	if (payload.isChecked !== undefined && payload.checkedAt === undefined) {
		merged.checkedAt = payload.isChecked ? Math.floor(mutation.createdAt / 1000) : null;
	}
	return merged;
}

export async function cacheItemsData<T extends OfflineItem>(items: T[], userId = activeUserId, requestStartedAt = Date.now(), completeChecklistId?: string): Promise<T[]> {
	await accountReady;
	if (!userId) return [];
	return offlineDb.transaction('rw', offlineDb.items, offlineDb.accountItems, offlineDb.pendingMutations, async () => {
		const pending = (await offlineDb.pendingMutations.orderBy('id').toArray()).filter(entry => entry.userId === userId);
		const deletions = new Set<string>();
		const positions = new Map<PendingMutation, Map<string, number>>();
		const sectionUpdates = new Map<PendingMutation, Set<string>>();
		for (const mutation of pending) {
			if (mutation.type === 'delete_item') deletions.add(mutation.payload.id as string);
			if (mutation.type !== 'manage_checklist') continue;
			const ids = mutation.payload.ids as string[];
			if (mutation.payload.action === 'deleteEntries') {
				for (const id of ids) deletions.add(id);
			} else if (mutation.payload.action === 'orderEntries') {
				positions.set(mutation, new Map(ids.map((id, index) => [id, index])));
			} else if (mutation.payload.action === 'updateSections') {
				const sections = mutation.payload.checklistSections as ChecklistSettings['checklistSections'];
				sectionUpdates.set(mutation, new Set(sections.map(section => section.id)));
			}
		}
		const effective: T[] = [];
		for (const item of items) {
			if (deletions.has(item.id)) continue;
			let merged = { ...item };
			const cached = await offlineDb.accountItems.get([userId, item.id]) ?? await offlineDb.items.get(item.id);
			// A GET begun before our write was acknowledged may finish after the
			// queue entry is gone. Preserve the confirmed value in that one race.
			if (cached && cachedForUser(cached, userId) && ((cached.localConfirmedAt !== undefined && cached.localConfirmedAt >= requestStartedAt) ||
				(cached.listId !== item.listId && cached.updatedAt > item.updatedAt))) merged = { ...merged, ...cached };
			for (const entry of pending) {
				const sectionIds = sectionUpdates.get(entry);
				if (sectionIds && entry.payload.listId === item.listId) merged = clearMissingChecklistSection(merged, sectionIds);
				if (entry.type === 'manage_checklist' && entry.payload.action === 'orderEntries' && entry.payload.listId === item.listId && entry.payload.sectionId === (merged.sectionId ?? null)) {
					const index = positions.get(entry)?.get(item.id);
					if (index !== undefined) merged.checklistPosition = index;
				}
				if ((entry.type === 'update_item' || entry.type === 'move_item') && entry.payload.id === item.id) merged = applyPendingItemChange(merged, entry);
			}
			await offlineDb.items.put({ ...merged, cacheUserId: userId ?? undefined });
			await offlineDb.accountItems.put({ ...merged, cacheUserId: userId });
			effective.push(merged);
		}
		if (completeChecklistId) {
			const liveIds = new Set(effective.map(item => item.id));
			for (const entry of pending) {
				if (entry.type === 'create_item' && entry.payload.listId === completeChecklistId) liveIds.add(entry.payload.id as string);
			}
			const previous = await offlineDb.accountItems.where('[cacheUserId+listId]').equals([userId, completeChecklistId]).toArray();
			for (const row of previous) {
				if (liveIds.has(row.id) || (row.localConfirmedAt ?? 0) >= requestStartedAt) continue;
				await offlineDb.accountItems.delete([userId, row.id]);
				const legacy = await offlineDb.items.get(row.id);
				if (legacy && cachedForUser(legacy, userId)) await offlineDb.items.delete(row.id);
			}
		}
		return effective;
	});
}

export async function getOfflineItems(listId: string): Promise<OfflineItem[]> {
	const userId = activeUserId;
	if (!userId) return [];
	return scopedRows(() => offlineDb.accountItems.where('[cacheUserId+listId]').equals([userId, listId]).toArray(), userId);
}

export async function getOfflineItem(userId: string, id: string): Promise<OfflineItem | undefined> {
	await accountReady;
	if (activeUserId !== userId) return undefined;
	return offlineDb.accountItems.get([userId, id]);
}

export async function getOfflineList(listId: string): Promise<OfflineList | undefined> {
	await accountReady;
	const list = activeUserId ? await offlineDb.accountLists.get([activeUserId, listId]) : undefined;
	return list && cachedForUser(list, activeUserId) ? list : undefined;
}

export async function updateOfflineItem(id: string, changes: Partial<OfflineItem>) {
	const userId = activeUserId;
	await offlineDb.items.update(id, changes);
	if (userId) await offlineDb.accountItems.update([userId, id], changes);
}

export async function deleteOfflineItem(id: string, listId: string, movedAt?: number) {
	const userId = activeUserId;
	if (!userId) return;
	await offlineDb.transaction('rw', offlineDb.accountItems, offlineDb.items, offlineDb.pendingMutations, async () => {
		const item = await offlineDb.accountItems.get([userId, id]);
		if (item?.listId !== listId || (movedAt !== undefined && item.updatedAt >= movedAt)) return;
		const pendingMove = await offlineDb.pendingMutations.where('type').equals('move_item')
			.filter(entry => entry.userId === userId && entry.payload.id === id).first();
		if (pendingMove) return;
		await offlineDb.accountItems.delete([userId, id]);
		const legacy = await offlineDb.items.get(id);
		if (legacy && cachedForUser(legacy, userId)) await offlineDb.items.delete(id);
	});
}

export async function updateOfflineList(id: string, changes: Partial<OfflineList>, userId = activeUserId) {
	const patch = { ...changes };
	if (changes.checklistSections) patch.checklistSections = changes.checklistSections.map(({ id, name }) => ({ id, name }));
	await offlineDb.lists.update(id, patch);
	if (userId) await offlineDb.accountLists.update([userId, id], patch);
}

export async function deleteOfflineList(id: string) {
	const userId = activeUserId;
	await offlineDb.lists.delete(id);
	if (userId) await offlineDb.accountLists.delete([userId, id]);
}

// ── Supplement-Cache ───────────────────────────────────────────────────────────

export async function cacheSupplements(supplements: OfflineSupplement[], userId = activeUserId) {
	await accountReady;
	if (!userId) return;
	const rows = supplements.map(supplement => ({
		...supplement,
		userId
	}));
	await offlineDb.supplements.bulkPut(rows);
}

// A server read can race with a local log and still return the old stock. The
// IndexedDB value wins while a log is pending and also when the local stock was
// confirmed after this particular GET had already started.
export async function mergePendingSupplementStock<T extends { id: string; stockQuantity: number | null }>(
	serverSupplements: T[],
	requestStartedAt = 0
): Promise<T[]> {
	const pending = (await offlineDb.pendingMutations
		.where('type')
		.equals('create_supplement_log')
		.toArray())
		.filter(belongsToActiveUser);
	const pendingIds = new Set(
		pending
			.map(mutation => mutation.payload.supplementId)
			.filter((id): id is string => typeof id === 'string')
	);
	const cachedRows = await offlineDb.supplements.bulkGet(serverSupplements.map(supplement => supplement.id));
	const cachedById = new Map(
		cachedRows
			.filter((row): row is OfflineSupplement =>
				row !== undefined && (!activeUserId || row.userId === undefined || row.userId === activeUserId)
			)
			.map(row => [row.id, row])
	);
	return serverSupplements.map(supplement => {
		const cached = cachedById.get(supplement.id);
		const localStockUpdatedAt = cached?.localStockUpdatedAt ?? 0;
		const localWriteWonRace = localStockUpdatedAt > 0 && localStockUpdatedAt >= requestStartedAt;
		return cached && (pendingIds.has(supplement.id) || localWriteWonRace)
			? { ...supplement, stockQuantity: cached.stockQuantity }
			: supplement;
	});
}

export async function getOfflineSupplements(): Promise<OfflineSupplement[]> {
	const rows = await offlineDb.supplements.toArray();
	return activeUserId ? rows.filter(row => row.userId === activeUserId) : [];
}

export async function cacheTodayLogs(logs: OfflineSupplementLog[], requestStartedAt = 0, userId = activeUserId): Promise<OfflineSupplementLog[]> {
	if (!userId) return logs;
	await accountReady;
	const d = new Date();
	d.setHours(0, 0, 0, 0);
	const from = d.getTime();
	const next = new Date(d);
	next.setDate(next.getDate() + 1);
	const to = next.getTime() - 1;
	return offlineDb.transaction('rw', offlineDb.supplementLogs, async () => {
		const localRows = (await offlineDb.supplementLogs.where('loggedAt').between(from, to, true, true).toArray())
			.filter(row => row.userId === userId);
		const serverClientIds = new Set(logs.map(log => log.clientLogId).filter((id): id is string => typeof id === 'string'));
		const preserved = localRows.filter(row => {
			if (!row.clientLogId || serverClientIds.has(row.clientLogId)) return false;
			const localConfirmedAt = row.localConfirmedAt ?? 0;
			return row.id === row.clientLogId || (localConfirmedAt > 0 && localConfirmedAt >= requestStartedAt);
		});
		if (localRows.length > 0) await offlineDb.supplementLogs.bulkDelete(localRows.map(row => row.id));
		const serverRows = logs.map(log => ({ ...log, userId }));
		const merged = [...serverRows, ...preserved];
		if (merged.length > 0) await offlineDb.supplementLogs.bulkPut(merged);
		return merged.sort((a, b) => a.loggedAt - b.loggedAt);
	});
}

export async function addOfflineLog(log: OfflineSupplementLog) {
	await offlineDb.supplementLogs.put(log);
}

export async function getOfflineTodayLogs(): Promise<OfflineSupplementLog[]> {
	const d = new Date();
	d.setHours(0, 0, 0, 0);
	const start = d.getTime();
	const next = new Date(d);
	next.setDate(next.getDate() + 1);
	const end = next.getTime() - 1;
	const rows = await offlineDb.supplementLogs.where('loggedAt').between(start, end, true, true).toArray();
	return activeUserId ? rows.filter(row => row.userId === activeUserId) : [];
}

// ── Rezept-Cache ───────────────────────────────────────────────────────────────

export async function cacheRecipes(recipes: OfflineRecipe[], userId = activeUserId, categories?: RecipeCategory[]) {
	await accountReady;
	if (!userId) return;
	await offlineDb.transaction('rw', offlineDb.recipes, offlineDb.recipeCategoryCatalog, async () => {
		await offlineDb.recipes.bulkPut(recipes.map(row => ({ ...row, cacheUserId: userId })));
		if (categories) await offlineDb.recipeCategoryCatalog.put({ userId, categories });
	});
}

export async function cacheRecipeCategories(categories: RecipeCategory[], userId = activeUserId) {
	await accountReady;
	if (userId) await offlineDb.recipeCategoryCatalog.put({ userId, categories });
}

export async function getOfflineRecipeCategories(userId = activeUserId): Promise<RecipeCategory[] | undefined> {
	await accountReady;
	if (userId && activeUserId === userId) return (await offlineDb.recipeCategoryCatalog.get(userId))?.categories;
}

export async function cacheRecipeCategoryAssignment(id: string, category: RecipeCategory | null, updatedAt: number, userId = activeUserId) {
	await accountReady;
	if (!userId) return;
	await offlineDb.transaction('rw', offlineDb.recipes, offlineDb.recipeDetails, offlineDb.recipeCategoryCatalog, async () => {
		const patch = { categoryId: category?.id ?? null, categoryName: category?.name ?? null, updatedAt };
		const listRow = await offlineDb.recipes.get(id);
		const detail = await offlineDb.recipeDetails.get(id);
		if (listRow && cachedForUser(listRow, userId)) await offlineDb.recipes.update(id, patch);
		if (detail && cachedForUser(detail, userId)) await offlineDb.recipeDetails.update(id, patch);
		const catalog = await offlineDb.recipeCategoryCatalog.get(userId);
		if (category && catalog && !catalog.categories.some(row => row.id === category.id)) {
			await offlineDb.recipeCategoryCatalog.update(userId, { categories: [...catalog.categories, category] });
		}
	});
}

export async function getOfflineRecipes(): Promise<OfflineRecipe[]> {
	return scopedRows(() => offlineDb.recipes.toArray());
}

export async function cacheRecipeDetail(detail: OfflineRecipeDetail, userId = activeUserId) {
	await accountReady;
	if (userId) await offlineDb.recipeDetails.put({ ...detail, cacheUserId: userId });
}

export async function getOfflineRecipeDetail(id: string): Promise<OfflineRecipeDetail | undefined> {
	await accountReady;
	const row = await offlineDb.recipeDetails.get(id);
	return row && cachedForUser(row, activeUserId) ? row : undefined;
}

// ── Wasser-Cache ───────────────────────────────────────────────────────────────

export async function cacheWaterLogs(logs: OfflineWaterLog[], userId = activeUserId) {
	await accountReady;
	if (userId) await offlineDb.waterLogs.bulkPut(logs.map(row => ({ ...row, cacheUserId: userId })));
}

export async function getOfflineWaterLogsToday(): Promise<OfflineWaterLog[]> {
	const d = new Date(); d.setHours(0, 0, 0, 0);
	return scopedRows(() => offlineDb.waterLogs.where('loggedAt').between(d.getTime(), d.getTime() + 86_400_000 - 1, true, true).toArray());
}

// ── Koffein-Cache ──────────────────────────────────────────────────────────────

export async function cacheCaffeineLogs(logs: OfflineCaffeineLog[], userId = activeUserId) {
	await accountReady;
	if (userId) await offlineDb.caffeineLogs.bulkPut(logs.map(row => ({ ...row, cacheUserId: userId })));
}

export async function getOfflineCaffeineLogsToday(): Promise<OfflineCaffeineLog[]> {
	const d = new Date(); d.setHours(0, 0, 0, 0);
	return scopedRows(() => offlineDb.caffeineLogs.where('loggedAt').between(d.getTime(), d.getTime() + 86_400_000 - 1, true, true).toArray());
}

// Koffein-Getränke-Katalog (admin-verwaltet, kein Pending-State) — voller Ersatz
// des Caches, damit Löschungen mitgezogen werden. Ermöglicht Offline-Loggen.
export async function cacheCaffeineDrinks(drinks: OfflineCaffeineDrink[]) {
	await offlineDb.caffeineDrinks.clear();
	if (drinks.length > 0) await offlineDb.caffeineDrinks.bulkPut(drinks);
}

export async function getOfflineCaffeineDrinks(): Promise<OfflineCaffeineDrink[]> {
	return offlineDb.caffeineDrinks.orderBy('sortOrder').toArray();
}

// ── Meditation-Cache ───────────────────────────────────────────────────────────

export async function cacheMeditationLogs(logs: OfflineMeditationLog[], userId = activeUserId) {
	await accountReady;
	if (userId) await offlineDb.meditationLogs.bulkPut(logs.map(row => ({ ...row, cacheUserId: userId })));
}

export async function getOfflineMeditationLogsToday(): Promise<OfflineMeditationLog[]> {
	const d = new Date(); d.setHours(0, 0, 0, 0);
	return scopedRows(() => offlineDb.meditationLogs.where('loggedAt').between(d.getTime(), d.getTime() + 86_400_000 - 1, true, true).toArray());
}

export async function getOfflineMeditationLogsRange(from: number, to: number): Promise<OfflineMeditationLog[]> {
	return scopedRows(() => offlineDb.meditationLogs.where('loggedAt').between(from, to, true, true).toArray());
}

// ── Init ───────────────────────────────────────────────────────────────────────

export function initSync(userId: string | null = null) {
	activeUserId = userId;
	setApiUserId(userId);
	if (!accountMigrationStarted && typeof localStorage !== 'undefined') {
		accountMigrationStarted = true;
		let legacyOwner: string | null = null;
		try { legacyOwner = localStorage.getItem('groly_settings_owner'); } catch { /* Storage may be unavailable. */ }
		accountReady = migrateAccountCache(legacyOwner);
		void accountReady.catch(error => console.error('Offline ownership migration failed', error));
	}
	if (typeof window === 'undefined') return;
	void countActivePendingMutations().then(count => networkStore.setPending(count));
	if (syncInitialized) {
		if (userId) void drainPendingMutations();
		return;
	}
	syncInitialized = true;
	window.addEventListener('online', () => {
		drainPendingMutations();
	});
	// Beim Foregrounding nach Hintergrund-Suspend (besonders iOS): das 'online'-Event
	// feuert dort unzuverlässig. Wir prüfen die Queue zusätzlich bei jedem
	// visibilitychange → visible, damit gestrandete Mutations nicht hängenbleiben.
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState !== 'visible') return;
		countActivePendingMutations().then((c) => {
			networkStore.setPending(c);
			if (c > 0) drainPendingMutations();
		});
	});
	// Wenn nur der Server kurz nicht erreichbar war, feuert der Browser kein neues
	// `online`-Event. Solange die App sichtbar ist, werden liegengebliebene Writes
	// deshalb regelmäßig erneut versucht.
	setInterval(() => {
		if (document.visibilityState !== 'visible' || !networkStore.online) return;
		countActivePendingMutations().then((count) => {
			if (count > 0) void drainPendingMutations();
		});
	}, 30_000);
	// Initial prüfen und ggf. sofort abarbeiten
	countActivePendingMutations().then((c) => {
		networkStore.setPending(c);
		if (c > 0) drainPendingMutations();
	});
}
