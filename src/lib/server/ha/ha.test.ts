import { beforeEach, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import Database from 'better-sqlite3';
import { db, sqlite } from '#lib/db';
import { haConnections, items, lists, listMembers } from '#lib/db/schema';
import { GET, POST } from '../../../routes/api/ha/v1/+server';
import { POST as confirmStatus } from '../../../routes/api/ha/v1/status/+server';
import { GET as stream } from '../../../routes/api/ha/v1/events/+server';
import * as management from '../../../routes/api/ha/connections/+server';
import { PUT, DELETE } from '../../../routes/api/items/[id]/+server';
import { GET as privateLists } from '../../../routes/api/lists/+server';
import { emitToListMembers } from '../userEvents';
import { cleanupOldData } from '../cleanup';

vi.mock('#lib/server/pushDebounce', () => ({ schedulePushForItemAdded: vi.fn() }));
vi.mock('#lib/db', async () => {
	const { default: Database } = await import('better-sqlite3');
	const { drizzle } = await import('drizzle-orm/better-sqlite3');
	const { migrate } = await import('drizzle-orm/better-sqlite3/migrator');
	const schema = await import('#lib/db/schema');
	const sqlite = new Database(':memory:');
	const db = drizzle(sqlite, { schema });
	migrate(db, { migrationsFolder: './src/lib/db/migrations' });
	return { db, sqlite };
});

function event(body?: object, token = '', user = '', id = '') {
	const headers = new Headers({ 'Content-Type': 'application/json' });
	if (token) headers.set('Authorization', 'Bearer ' + token);
	if (user) headers.set('X-Groly-User', user);
	const url = new URL('http://localhost');
	return { request: new Request(url, { method: body ? 'POST' : 'GET', headers, body: JSON.stringify(body) }),
		url, params: { id }, cookies: { get: () => user || undefined }, getClientAddress: () => 'local' } as never;
}
const manage = (body: object, user = 'owner') => management.POST(event(body, '', user));
const create = { action: 'create', listIds: ['a', 'b', 'c'] };
let key: string, id: string;
const snapshot = async () => (await GET(event(undefined, key))).json();
const send = (body: object) => POST(event({ revision: 1, requestId: randomUUID(), ...body }, key));
const add = { action: 'add', listId: 'a', name: 'Milch' };

beforeEach(async () => {
	sqlite.exec(`DELETE FROM users;
		INSERT INTO users (id,username,password_hash,created_at,updated_at) VALUES
			('owner','Owner','fixture',1,1), ('member','Member','fixture',1,1);
		INSERT INTO sessions (id,user_id,created_at,expires_at) VALUES ('owner','owner',1,4000000000),('member','member',1,4000000000);
		INSERT INTO lists (id,name,owner_id,created_at,updated_at,kind) VALUES
			('a','A','owner',1,1,'shopping'), ('b','B','owner',1,1,'shopping'), ('c','C','owner',1,1,'shopping'),
			('private','private','owner',1,1,'shopping'), ('foreign','foreign','member',1,1,'shopping'), ('tasks','tasks','owner',1,1,'checklist');
		INSERT INTO list_members (list_id,user_id,permission,status) VALUES ('a','member','write','accepted');`);
	({ key, id } = await (await manage(create)).json());
});

it('upgrades populated 0055 without changing prior records', () => {
	const previous = new Database(':memory:');
	try {
		const migrations = readMigrationFiles({ migrationsFolder: './src/lib/db/migrations' });
		for (const migration of migrations.slice(0, 56)) for (const statement of migration.sql) previous.exec(statement);
		previous.exec(`INSERT INTO users (id,username,password_hash,created_at,updated_at) VALUES ('u','u','test',1,1);
			INSERT INTO lists (id,name,owner_id,created_at,updated_at) VALUES ('a','A','u',1,1);
			INSERT INTO items (id,list_id,name,created_at,updated_at) VALUES ('x','a','Milk',1,1)`);
		for (const statement of migrations[56].sql) previous.exec(statement);
		expect(previous.prepare('SELECT name FROM items').get()).toEqual({ name: 'Milk' });
		expect(previous.prepare('SELECT * FROM ha_connections').all()).toEqual([]);
		expect(previous.prepare('SELECT * FROM ha_grants').all()).toEqual([]);
		previous.exec(`INSERT INTO ha_connections (id,owner_id,digest) VALUES ('connection','u','test');
			INSERT INTO ha_grants (connection_id,list_id) VALUES ('connection','a')`);
		for (const statement of migrations[57].sql) previous.exec(statement);
		expect(previous.prepare('SELECT last_confirmed_at FROM ha_connections').get()).toEqual({ last_confirmed_at: null });
		expect(previous.prepare('SELECT list_id FROM ha_grants').get()).toEqual({ list_id: 'a' });
		for (const statement of migrations[58].sql) previous.exec(statement);
		expect(previous.prepare('SELECT grant_revision FROM ha_grants').get()).toEqual({ grant_revision: 1 });
		expect(previous.pragma('foreign_key_check')).toEqual([]);
	} finally { previous.close(); }
});

it('separates session and bearer, denies members, ungranted lists and checklists', async () => {
	expect((await GET(event())).status).toBe(401);
	expect((await GET(event(undefined, key + 'x'))).status).toBe(401);
	expect((await privateLists(event(undefined, key))).status).toBe(401);
	expect((await management.GET(event(undefined, key))).status).toBe(401);
	expect(JSON.stringify(db.select().from(haConnections).all())).not.toContain(key);
	expect(await (await management.GET(event(undefined, '', 'owner'))).text()).not.toContain(key);
	expect((await manage({ action: 'revoke', id, revision: 1 }, 'member')).status).toBe(404);
	for (const listId of ['tasks', 'foreign', 'private']) {
		expect((await send({ ...add, listId })).status).toBe(403);
		if (listId !== 'private') expect((await manage({ ...create, listIds: [listId] })).status).toBe(403);
	}
	const { id: itemId } = await (await send(add)).json();
	for (const permission of ['write', 'read']) {
		sqlite.prepare('UPDATE list_members SET permission=?').run(permission);
		expect((await manage({ ...create, listIds: ['a'] }, 'member')).status).toBe(403);
		expect((await PUT(event({ name: 'Bread' }, '', 'member', itemId))).status).toBe(permission === 'write' ? 200 : 404);
	}
	expect((await send({ ...add, ownerId: 'member' })).status).toBe(400);
	expect((await send({ ...add, listId: undefined })).status).toBe(400);
	expect((await send({ ...add, name: 'x'.repeat(17000) })).status).toBe(400);
	expect((await send({ action: 'createList', name: 'D' })).status).toBe(400);
	expect((await send({ action: 'createList', name: 'D', listId: 'a' })).status).toBe(400);
	expect((await manage({ ...create, canCreate: true })).status).toBe(400);
	expect((await manage({ ...create, listIds: [] })).status).toBe(400);
	expect(await snapshot()).not.toHaveProperty('canCreate');
	expect(db.select().from(lists).all()).toHaveLength(6);
	expect((await snapshot()).items).toHaveLength(1);
});

it('exports empty native details as null without rewriting saved items', async () => {
	await send(add);
	for (const detail of ['', '   ', '2 L']) {
		sqlite.prepare('UPDATE items SET quantity_info = ?').run(detail);
		expect((await snapshot()).items[0].quantityInfo).toBe(detail.trim() || null);
		expect(sqlite.prepare('SELECT quantity_info FROM items').get()).toEqual({ quantity_info: detail });
	}
});

it('replays lost responses, distinguishes details, and never resurrects cleaned items', async () => {
	const first = { ...add, requestId: randomUUID() };
	const { id: itemId } = await (await send(first)).json();
	expect(await (await send(add)).json()).toMatchObject({ id: itemId });
	expect((await send({ ...first, name: 'Eier' })).status).toBe(409);
	await send({ ...add, quantityInfo: 'laktosefrei' });
	const { version } = (await snapshot()).items[0];
	const patch = { action: 'update', listId: 'a', itemId, version, isChecked: true };
	expect((await send({ ...patch, listId: 'b' })).status).toBe(404);
	expect((await send(patch)).status).toBe(200);
	expect((await snapshot()).items).toMatchObject([{ isChecked: true }, { quantityInfo: 'laktosefrei', isChecked: false }]);
	sqlite.exec('UPDATE items SET checked_at=1 WHERE is_checked=1');
	cleanupOldData();
	expect(await (await send(first)).json()).toEqual({ id: itemId, replay: true });
	expect((await snapshot()).items).toHaveLength(1);
	expect((await snapshot()).deleted).toEqual([]);
	expect((await (await send(add)).json()).id).not.toBe(itemId);
});

it.each([true, false])('keeps offline Groly completion when HA goes first = %s', async haFirst => {
	await send(add);
	const { id: itemId, version } = (await snapshot()).items[0];
	const rename = () => send({ action: 'update', listId: 'a', itemId, version, name: 'Milk' });
	if (haFirst) expect((await rename()).status).toBe(200);
	expect((await PUT(event({ listId: 'a', clientUpdatedAt: version, isChecked: true }, '', 'owner', itemId))).status).toBe(200);
	expect((await rename()).status).toBe(409);
	expect((await snapshot()).items[0].isChecked).toBe(true);
	expect((await PUT(event({ listId: 'a', clientUpdatedAt: version, isChecked: false }, '', 'owner', itemId))).status).toBe(409);
});

it('requires confirmed deletion, supports reopening and reports explicit native deletion', async () => {
	await send(add);
	const target = async () => {
		const item = (await snapshot()).items[0];
		return { listId: 'a', itemId: item.id, version: item.version };
	};
	for (const isChecked of [true, false]) {
		expect((await send({ action: 'update', ...await target(), isChecked })).status).toBe(200);
		expect((await snapshot()).items[0].isChecked).toBe(isChecked);
	}
	const deletion = { action: 'delete', ...await target(), requestId: randomUUID() };
	expect((await send(deletion)).status).toBe(400);
	expect((await send({ ...deletion, confirmed: true })).status).toBe(200);
	expect((await send({ ...deletion, confirmed: true })).status).toBe(200);
	const { id: itemId } = await (await send(add)).json();
	await DELETE(event(undefined, '', 'owner', itemId));
	expect((await snapshot()).deleted).toHaveLength(2);
});

it('requires explicit access to a fourth Groly list and preserves native metadata and membership', async () => {
	const listId = 'fourth';
	db.insert(lists).values({ id: listId, name: 'Fourth', ownerId: 'owner', createdAt: 1, updatedAt: 1 }).run();
	expect((await snapshot()).lists).toHaveLength(3);
	expect((await send({ ...add, listId })).status).toBe(403);
	expect((await manage({ action: 'update', id, revision: 1, listIds: [...create.listIds, listId] })).status).toBe(200);
	expect((await snapshot()).lists).toHaveLength(4);
	expect(db.select().from(listMembers).all()).toHaveLength(1);
	sqlite.prepare("UPDATE lists SET name='Renamed', location_name='Secret', description='Private', icon_id='cart' WHERE id=?").run(listId);
	db.insert(listMembers).values({ listId, userId: 'member', permission: 'read' }).run();
	await send({ ...add, listId, revision: 2 });
	const state = await snapshot();
	expect(state.items).toHaveLength(1);
	expect(state.items[0].listId).toBe(listId);
	await PUT(event({ listId, isChecked: true }, '', 'owner', state.items[0].id));
	expect((await snapshot()).items[0].isChecked).toBe(true);
	expect(JSON.stringify(state)).not.toMatch(/Secret|Private|cart|member|owner|category|username/i);
	expect(db.select().from(lists).all().find(l => l.id === listId)).toMatchObject({ ownerId: 'owner', name: 'Renamed', locationName: 'Secret', description: 'Private', iconId: 'cart' });
	expect(db.select().from(listMembers).all().find(l => l.listId === listId)?.permission).toBe('read');
});

it('filters live changes, closes on scope loss and rejects requests already reading a body', async () => {
	const reader = (await stream(event(undefined, key))).body!.getReader();
	const read = async () => new TextDecoder().decode((await reader.read()).value);
	expect(await read()).toContain('refresh');
	emitToListMembers('private', { name: 'hidden' });
	emitToListMembers('foreign', { name: 'hidden' });
	await send(add);
	expect(await read()).toBe('data: {"type":"changed","listId":"a"}\n\n');
	// Hold the request body until the grant has actually been removed.
	let finish!: () => void;
	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			finish = () => {
				controller.enqueue(new TextEncoder().encode(JSON.stringify({ ...add, name: 'Pending', revision: 1, requestId: randomUUID() })));
				controller.close();
			};
		}
	});
	const slow = event(undefined, key) as { request: Request };
	slow.request = new Request('http://localhost', {
		method: 'POST', headers: slow.request.headers, body, duplex: 'half'
	} as RequestInit);
	const pending = POST(slow as never);
	await manage({ ...create, action: 'update', id, revision: 1, listIds: ['b'] });
	expect((await reader.read()).done).toBe(true);
	expect((await send(add)).status).toBe(403);
	finish();
	expect((await pending).status).toBe(403);
	sqlite.exec("UPDATE lists SET owner_id='member' WHERE id='b'");
	expect((await snapshot()).lists).toEqual([]);
	expect((await send({ ...add, listId: 'b', revision: 2 })).status).toBe(403);
	const rotated = await (await manage({ action: 'rotate', revision: 2, id })).json();
	expect((await GET(event(undefined, key))).status).toBe(401);
	key = rotated.key;
	expect((await GET(event(undefined, key))).status).toBe(200);
	await manage({ action: 'revoke', revision: 3, id });
	expect((await GET(event(undefined, key))).status).toBe(401);
	expect(db.select().from(items).all()).toHaveLength(1);
});

it('rejects stale grants, malformed operations and missing article IDs without partial writes', async () => {
	const current = { ...create, action: 'update', revision: 1, id };
	expect((await manage({ ...current, listIds: ['a', 'foreign'] })).status).toBe(403);
	expect((await snapshot()).lists).toHaveLength(3);
	expect((await manage(current)).status).toBe(200);
	expect((await manage(current)).status).toBe(409);
	expect((await send(add)).status).toBe(409);
	for (const change of [{ action: 'delete', confirmed: true }, { action: 'update', name: 'Milk' },
		{ action: 'add', name: ' ' }, { action: 'add', name: 'Milk', quantityInfo: 2 }]) {
		expect((await send({ ...change, listId: 'a', revision: 2 })).status).toBe(400);
	}
	expect((await snapshot()).items).toEqual([]);
});

it('limits connections and requests and closes the stream on key revocation', async () => {
	const readers = [];
	for (let i = 0; i < 3; i++) {
		const reader = (await stream(event(undefined, key))).body!.getReader();
		await reader.read();
		readers.push(reader);
	}
	expect((await stream(event(undefined, key))).status).toBe(429);
	await manage({ action: 'revoke', id, revision: 1 });
	for (const reader of readers) expect((await reader.read()).done).toBe(true);
	vi.useFakeTimers();
	try {
		vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
		for (let i = 0; i < 30; i++) expect((await GET(event())).status).toBe(401);
		expect((await GET(event())).status).toBe(429);
	} finally { vi.useRealTimers(); }
});

it('recovers a scoped snapshot on reconnect without duplicating events or leaking account data', async () => {
	const first = (await stream(event(undefined, key))).body!.getReader();
	await first.cancel();
	const command = { ...add, requestId: randomUUID() };
	await send(command);
	const next = (await stream(event(undefined, key))).body!.getReader();
	expect(new TextDecoder().decode((await next.read()).value)).toContain('refresh');
	await send(command);
	await send({ ...add, listId: 'c', quantityInfo: '2' });
	expect(new TextDecoder().decode((await next.read()).value)).toBe('data: {"type":"changed","listId":"c"}\n\n');
	expect((await snapshot()).items).toHaveLength(2);
	sqlite.exec("UPDATE users SET must_change_password=1 WHERE id='owner'");
	emitToListMembers('a', {});
	expect((await next.read()).done).toBe(true);
	expect((await GET(event(undefined, key))).status).toBe(401);
});

it('enforces one key per owner without changing existing grants on duplicate creation', async () => {
	const duplicate = { action: 'create', listIds: ['private'] };
	expect((await manage(duplicate)).status).toBe(409);
	expect((await snapshot()).lists).toHaveLength(3);
	expect((await send({ ...add, listId: 'private' })).status).toBe(403);
	expect(() => sqlite.exec("INSERT INTO ha_connections (id,owner_id,digest) VALUES ('extra','owner','other')")).toThrow(/UNIQUE/);
	const other = await (await manage({ action: 'create', listIds: ['foreign'] }, 'member')).json();
	expect((await (await GET(event(undefined, other.key))).json()).lists).toEqual([{ id: 'foreign', name: 'foreign', grantRevision: 1 }]);
	expect((await manage({ action: 'update', id, revision: 1, listIds: [] })).status).toBe(200);
	expect((await manage(duplicate)).status).toBe(409);
	expect((await snapshot()).lists).toEqual([]);
	expect((await manage({ action: 'revoke', id, revision: 2 })).status).toBe(200);
	expect((await GET(event(undefined, key))).status).toBe(401);
	const results = await Promise.all([manage(duplicate), manage(duplicate)]);
	expect(results.map(r => r.status).sort()).toEqual([200, 409]);
	expect((await GET(event(undefined, other.key))).status).toBe(200);
});

it('requires explicit current-key confirmation and keeps stale connections configured', async () => {
	const state = async () => (await (await management.GET(event(undefined, '', 'owner'))).json()).connection;
	const { connectionId, revision } = await snapshot();
	const body = { connectionId, revision };
	expect((await confirmStatus(event(body, '', 'owner'))).status).toBe(401);
	expect((await confirmStatus(event({ ...body, lastConfirmedAt: 123 }, key))).status).toBe(400);
	expect((await confirmStatus(event({ ...body, connectionId: 'other' }, key))).status).toBe(409);
	expect((await confirmStatus(event({ ...body, revision: 2 }, key))).status).toBe(409);
	expect(await state()).toMatchObject({ active: false, lastConfirmedAt: null });
	const ack = await (await confirmStatus(event(body, key))).json();
	expect(ack).toEqual({ ...body, apiVersion: 1, lastConfirmedAt: expect.any(Number) });
	expect(await state()).toMatchObject({ active: true, lastConfirmedAt: ack.lastConfirmedAt, revision });
	await manage({ action: 'update', id, revision, listIds: [] });
	expect((await confirmStatus(event(body, key))).status).toBe(409);
	expect(await state()).toMatchObject({ active: true, revision: 2 });
	sqlite.exec('UPDATE ha_connections SET last_confirmed_at = unixepoch() - 1490');
	expect((await state()).active).toBe(true);
	sqlite.exec('UPDATE ha_connections SET last_confirmed_at = unixepoch() - 1500');
	expect(await state()).toMatchObject({ active: false, lastConfirmedAt: expect.any(Number) });
	expect((await confirmStatus(event({ connectionId, revision: 2 }, key))).status).toBe(200);
	expect((await state()).active).toBe(true);
	const rotated = await (await manage({ action: 'rotate', revision: 2, id })).json();
	const next = { connectionId, revision: 3 };
	expect((await confirmStatus(event(next, key))).status).toBe(401);
	expect(await state()).toMatchObject({ active: false, lastConfirmedAt: null });
	expect((await confirmStatus(event(next, rotated.key))).status).toBe(200);
	await manage({ action: 'revoke', revision: 3, id });
	expect((await confirmStatus(event(next, rotated.key))).status).toBe(401);
	expect(await state()).toBeNull();
});

it('distinguishes a new grant after an offline gap from uninterrupted grants and key rotation', async () => {
	const revisions = async () => Object.fromEntries((await snapshot()).lists.map(
		(l: { id: string; grantRevision: number }) => [l.id, l.grantRevision]));
	expect(await revisions()).toEqual({ a: 1, b: 1, c: 1 });
	await manage({ action: 'update', id, revision: 1, listIds: ['b'] });
	await manage({ action: 'update', id, revision: 2, listIds: ['b', 'a'] });
	expect(await revisions()).toEqual({ a: 3, b: 1 });
	key = (await (await manage({ action: 'rotate', id, revision: 3 })).json()).key;
	expect(await revisions()).toEqual({ a: 3, b: 1 });
});
