import type { RequestHandler } from './$types';
import { authGuard } from '#lib/auth/middleware';
import { now } from '#lib/auth';
import { isValidCategoryKey } from '#lib/categories';
import { db } from '#lib/db';
import { items, lists, users } from '#lib/db/schema';
import type { ItemMoveChanges, ItemMoveFailure, ItemMoveListCounts } from '#lib/itemMoves';
import { getListAccess } from '#lib/server/checklists';
import { toAddedItemEventPayload } from '#lib/server/itemEventPayload';
import { emitToListMembers } from '#lib/server/userEvents';
import { count, eq, inArray, sql } from 'drizzle-orm';

function itemPayload(item: typeof items.$inferSelect) {
	const username = item.createdBy
		? db.select({ username: users.username }).from(users).where(eq(users.id, item.createdBy)).get()?.username ?? null
		: null;
	return toAddedItemEventPayload(item, username);
}

function listCounts(listIds: string[], userId: string): ItemMoveListCounts[] {
	return [...new Set(listIds)].flatMap(id => {
		const { list } = getListAccess(id, userId);
		if (!list) return [];
		const counts = db.select({ totalCount: count(), openCount: sql<number>`count(case when ${items.isChecked} = 0 then 1 end)` })
			.from(items).where(eq(items.listId, id)).get()!;
		return [{ id, updatedAt: list.updatedAt, ...counts }];
	});
}

export const PUT: RequestHandler = async (event) => {
	const { error, user } = authGuard(event);
	if (error) return error;
	const userId = user!.id;
	const body = await event.request.json().catch(() => null);
	const { listId, targetListId, clientUpdatedAt, changes } = body ?? {};
	if (typeof listId !== 'string' || typeof targetListId !== 'string' || !listId || !targetListId || listId === targetListId) {
		return Response.json({ reason: 'invalid_move' satisfies ItemMoveFailure }, { status: 400 });
	}

	const item = db.select().from(items).where(eq(items.id, event.params.id)).get();
	const current = item && getListAccess(item.listId, userId).list ? item : null;
	const listIds = [listId, targetListId];
	const fail = (status: number, reason: ItemMoveFailure) => Response.json({
		reason,
		item: current ? itemPayload(current) : null,
		lists: listCounts(listIds, userId)
	}, { status });
	if (!current) return fail(404, 'source_unavailable');
	if (!Number.isSafeInteger(clientUpdatedAt) || !changes || typeof changes !== 'object' || Array.isArray(changes) ||
		(changes.name !== undefined && (typeof changes.name !== 'string' || !changes.name.trim())) ||
		(changes.quantityInfo != null && typeof changes.quantityInfo !== 'string') ||
		(changes.categoryOverride != null && !isValidCategoryKey(changes.categoryOverride))) return fail(400, 'invalid_move');
	const target = getListAccess(targetListId, userId);
	const canWriteTarget = target.list?.kind === 'shopping' && (target.permission === 'owner' || target.permission === 'write');
	// A retry after a lost response must not reapply edits or emit a second move.
	if (current.listId === targetListId && target.list?.kind === 'shopping') {
		return Response.json({ item: itemPayload(current), lists: listCounts(listIds, userId) });
	}
	if (current.listId !== listId) return fail(409, 'item_changed');
	const source = getListAccess(listId, userId);
	if (source.list?.kind !== 'shopping' || (source.permission !== 'owner' && source.permission !== 'write')) {
		return fail(403, 'source_unavailable');
	}
	if (!canWriteTarget) return fail(403, 'target_unavailable');
	if (current.updatedAt !== clientUpdatedAt) return fail(409, 'item_changed');

	const timestamp = now();
	const edits: ItemMoveChanges = {};
	if (changes.name !== undefined) edits.name = changes.name.trim();
	if (changes.quantityInfo !== undefined) edits.quantityInfo = changes.quantityInfo?.trim() || null;
	if (changes.categoryOverride !== undefined) edits.categoryOverride = changes.categoryOverride;
	const moved = db.transaction(tx => {
		const next = tx.update(items).set({ ...edits, listId: targetListId,
			updatedAt: Math.max(timestamp, current.updatedAt + 1) }).where(eq(items.id, current.id)).returning().get();
		tx.update(lists).set({ updatedAt: timestamp }).where(inArray(lists.id, listIds)).run();
		return next;
	});
	const payload = itemPayload(moved);
	const counts = listCounts(listIds, userId);
	emitToListMembers(listId, { type: 'item_deleted', listId, id: current.id, wasChecked: current.isChecked,
		itemRevision: moved.updatedAt, listUpdatedAt: timestamp, listCounts: counts.find(row => row.id === listId), byUserId: userId });
	emitToListMembers(targetListId, { type: 'item_added', listId: targetListId, item: payload,
		listUpdatedAt: timestamp, listCounts: counts.find(row => row.id === targetListId), byUserId: userId });
	return Response.json({ item: payload, lists: counts });
};
