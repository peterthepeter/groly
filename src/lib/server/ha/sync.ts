import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '#lib/db';
import { haDeletions, haEdits, haReceipts, items, lists, users } from '#lib/db/schema';
import { generateId, now } from '#lib/auth';
import { persistItemCreate } from '#lib/server/itemCreate';
import { getCategoryPreference } from '#lib/server/categoryPreferences';
import { toAddedItemEventPayload, toUpdatedItemEventPayload } from '#lib/server/itemEventPayload';
import { emitToListMembers } from '#lib/server/userEvents';
import { schedulePushForItemAdded } from '#lib/server/pushDebounce';
import { digest, failure, grants, only, validId, type Body, type Connection } from './access';
import { integrationBase, recordDeletion } from './conflicts';

export function snapshot(connection: Connection) {
	const { id, ownerId, revision } = connection;
	const allowed = grants(ownerId, id);
	const ids = allowed.map(l => l.id);
	const entries = db.select({
		id: items.id, listId: items.listId, name: items.name, quantityInfo: items.quantityInfo,
		isChecked: items.isChecked, version: items.updatedAt
	}).from(items).where(inArray(items.listId, ids)).all();
	// Older native edits can leave an empty string after clearing a detail.
	for (const item of entries) {
		if (!item.quantityInfo?.trim()) item.quantityInfo = null;
	}
	// A native client can reuse an item ID when undoing a deletion.
	const live = new Set(entries.map(item => item.id));
	const deleted = db.select().from(haDeletions).where(inArray(haDeletions.listId, ids)).all()
		.filter(row => !live.has(row.itemId));
	return Response.json({ apiVersion: 1, connectionId: id, revision, complete: true, lists: allowed, items: entries, deleted });
}

const validText = (value: unknown): value is string =>
	typeof value === 'string' && value.trim().length > 0 && value.length <= 512 && !/\p{Cc}/u.test(value);

export function mutate(c: Connection, body: Body) {
	const { action, requestId, listId, itemId, version, name, quantityInfo, isChecked } = body;
	const invalid = () => failure(400, 'invalid');
	const forbidden = () => failure(403, 'forbidden');
	const conflict = () => failure(409, 'conflict');
	if (!validId(requestId) || requestId.length < 16) return invalid();
	const common = ['requestId', 'action', 'revision'];
	if (!validId(listId) || (action !== 'add' && action !== 'update' && action !== 'delete')) return invalid();
	const list = grants(c.ownerId, c.id).find(l => l.id === listId);
	if (!list) return forbidden();
	const fingerprint = digest(JSON.stringify(body, Object.keys(body).sort()));
	const receipt = db.select().from(haReceipts).where(and(
		eq(haReceipts.connectionId, c.id), eq(haReceipts.requestId, requestId)
	)).get();
	if (receipt) {
		if (receipt.fingerprint !== fingerprint) return conflict();
		return Response.json({ id: receipt.resultId, replay: true });
	}
	if (body.revision !== c.revision) return conflict();
	const ts = now();
	function success(id: string) {
		db.insert(haReceipts).values({ connectionId: c.id, requestId: requestId as string, fingerprint, resultId: id }).run();
		return Response.json({ id, replay: false });
	}
	const event = { listId, listUpdatedAt: ts, byUserId: c.ownerId };
	const patch = ['name', 'quantityInfo', 'isChecked'];
	if (name !== undefined && !validText(name)) return invalid();
	if (quantityInfo != null && !validText(quantityInfo)) return invalid();
	if (isChecked !== undefined && typeof isChecked !== 'boolean') return invalid();
	const duplicate = (title: string, detail: string | null) => db.select({ id: items.id }).from(items)
		.where(and(eq(items.listId, listId), eq(items.isChecked, false), eq(items.name, title),
			sql`coalesce(${items.quantityInfo}, '') = ${detail ?? ''}`)).limit(2).all();

	if (action === 'add') {
		if (!only(body, ...common, 'listId', 'name', 'quantityInfo') || !validText(name)) return invalid();
		const title = name.trim();
		const detail = quantityInfo?.trim() ?? null;
		const matches = duplicate(title, detail);
		if (matches.length > 1) return conflict();
		if (matches.length) return success(matches[0].id);
		const { item, inserted } = persistItemCreate(db, {
			id: generateId(16), listId, name: title, quantityInfo: detail, createdBy: c.ownerId,
			categoryOverride: getCategoryPreference(c.ownerId, title), createdAt: ts, updatedAt: ts
		});
		if (!inserted) return conflict();
		const result = success(item.id);
		emitToListMembers(listId, { ...event, type: 'item_added', item: toAddedItemEventPayload(item, c.username) });
		schedulePushForItemAdded({ listId, listName: list.name, itemName: title, adderUserId: c.ownerId,
			adderUsername: c.username, url: `/listen/${listId}` });
		return result;
	}

	if (!validId(itemId) || !Number.isSafeInteger(version)) return invalid();
	const target = [...common, 'listId', 'itemId', 'version'];
	const where = and(eq(items.id, itemId), eq(items.listId, listId));
	const item = db.select().from(items).where(where).get();
	if (!item) return failure(404, 'missing');
	if (item.updatedAt !== version) return conflict();
	if (action === 'delete') {
		if (body.confirmed !== true || !only(body, ...target, 'confirmed')) return invalid();
		recordDeletion(item);
		db.delete(items).where(where).run();
		db.update(lists).set({ updatedAt: ts }).where(eq(lists.id, listId)).run();
		const result = success(itemId);
		emitToListMembers(listId, { ...event, type: 'item_deleted', id: itemId, wasChecked: item.isChecked });
		return result;
	}
	if (action !== 'update' || !only(body, ...target, ...patch) || !patch.some(k => k in body)) return invalid();
	const title = name?.trim() ?? item.name;
	const detail = quantityInfo === undefined ? item.quantityInfo : quantityInfo?.trim() ?? null;
	const checked = isChecked ?? item.isChecked;
	if (title === item.name && detail === item.quantityInfo && checked === item.isChecked) return success(itemId);
	if (!checked && duplicate(title, detail).some(row => row.id !== itemId)) return conflict();
	const updatedAt = Math.max(ts, version + 1);
	const base = integrationBase(item);
	const updated = db.update(items).set({
		name: title, quantityInfo: detail, isChecked: checked, updatedAt,
		checkedAt: checked ? item.checkedAt ?? ts : null,
		createdBy: item.isChecked && !checked ? c.ownerId : item.createdBy
	}).where(where).returning().get();
	db.insert(haEdits).values({ itemId, base, version: updatedAt })
		.onConflictDoUpdate({ target: haEdits.itemId, set: { base, version: updatedAt } }).run();
	db.update(lists).set({ updatedAt: ts }).where(eq(lists.id, listId)).run();
	const result = success(itemId);
	const creator = updated.createdBy && db.select({ username: users.username }).from(users)
		.where(eq(users.id, updated.createdBy)).get();
	emitToListMembers(listId, { ...event, type: 'item_updated',
		item: toUpdatedItemEventPayload(updated, creator ? creator.username : null),
		openCountDelta: Number(item.isChecked) - Number(checked) });
	return result;
}
