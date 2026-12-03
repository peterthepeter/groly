import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { on } from '#lib/sseStore.svelte';
import { networkStore } from '#lib/stores/online.svelte';
import { offlineDb, type OfflineItem, type OfflineList } from './db';
import {
	cacheItemsData, cacheListsData, deleteOfflineItem, drainPendingMutations, getOfflineItems, getOfflineLists,
	getPendingCreateItems, initSync, queueItemMove, queueItemUpdate
} from './manager';

const userId = 'shopper';
const source: OfflineList = { id: 'source', ownerId: userId, name: 'Source', description: null, openCount: 1, totalCount: 1, updatedAt: 1 };
const destination: OfflineList = { ...source, id: 'destination', name: 'Destination', ownerId: 'other', userPermission: 'write', openCount: 0, totalCount: 0 };
const item: OfflineItem = { id: 'item', listId: source.id, name: 'Milk', quantityInfo: '1 bottle', categoryOverride: null,
	isChecked: false, checkedAt: null, updatedAt: 1 };

describe('offline shopping item moves', () => {
	beforeEach(async () => {
		await offlineDb.open();
		initSync(userId);
		vi.spyOn(networkStore, 'online', 'get').mockReturnValue(false);
		await cacheListsData([source, destination]);
		await cacheItemsData([item]);
	});

	afterEach(async () => {
		initSync(null);
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
		await offlineDb.delete();
	});

	it('keeps the move through stale reads and a failed response, then syncs subsequent edits', async () => {
		const cachedBeforeMove = Date.now() - 1;
		await queueItemMove(userId, item.id, source.id, destination.id, { quantityInfo: '2 bottles' }, item.updatedAt);
		expect(await getOfflineItems(source.id)).toEqual([]);
		expect(await getOfflineItems(destination.id)).toMatchObject([{ ...item, listId: destination.id, quantityInfo: '2 bottles' }]);
		expect(await getPendingCreateItems(userId, destination.id)).toHaveLength(1);
		expect(await cacheItemsData([item], userId, cachedBeforeMove)).toMatchObject([{ listId: destination.id }]);
		expect(await getOfflineLists()).toEqual(expect.arrayContaining([
			expect.objectContaining({ id: source.id, openCount: 0 }), expect.objectContaining({ id: destination.id, openCount: 1 })
		]));
		await queueItemUpdate(userId, item.id, { isChecked: true });
		const fetchMock = vi.fn().mockRejectedValueOnce(new Error('Lost response'))
			.mockResolvedValueOnce(Response.json({ item: { ...item, listId: destination.id, quantityInfo: '2 bottles', updatedAt: 2 }, lists: [
				{ ...source, openCount: 0, totalCount: 0 }, { ...destination, openCount: 1, totalCount: 1 }
			] }))
			.mockResolvedValueOnce(Response.json({ updatedAt: 3 }));
		vi.stubGlobal('fetch', fetchMock);
		await drainPendingMutations();
		expect(await offlineDb.pendingMutations.count()).toBe(2);
		await drainPendingMutations();
		expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/items/item/move', '/api/items/item/move', '/api/items/item']);
		expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toMatchObject({ listId: destination.id, clientUpdatedAt: 2, isChecked: true });
		await deleteOfflineItem(item.id, source.id, 2);
		await cacheItemsData([item], userId, cachedBeforeMove);
		expect(await getOfflineItems(source.id)).toEqual([]);
		expect(await getOfflineItems(destination.id)).toMatchObject([{ isChecked: true, updatedAt: 3 }]);
		expect(await offlineDb.pendingMutations.count()).toBe(0);
	});

	it('restores the server item in the source and discards destination-only writes if the target is rejected', async () => {
		const listener = vi.fn();
		const off = on('item_move_changed', listener);
		try {
			await queueItemMove(userId, item.id, source.id, destination.id, { name: 'Offline edit' }, item.updatedAt);
			await queueItemUpdate(userId, item.id, { isChecked: true });
			await cacheListsData([source], userId, true);
			const serverItem = { ...item, name: 'Fresh milk', updatedAt: 2 };
			const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ reason: 'target_unavailable', item: serverItem, lists: [source] }, { status: 403 }));
			vi.stubGlobal('fetch', fetchMock);
			await drainPendingMutations();
			expect(await getOfflineItems(source.id)).toMatchObject([serverItem]);
			expect(await getOfflineItems(destination.id)).toEqual([]);
			expect(await offlineDb.pendingMutations.count()).toBe(0);
			expect(fetchMock).toHaveBeenCalledTimes(1);
			expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ reason: 'target_unavailable', listId: source.id, targetListId: destination.id }));
		} finally { off(); }
	});
});
