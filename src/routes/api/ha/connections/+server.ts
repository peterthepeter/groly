import type { RequestHandler } from './$types';
import { and, eq, notInArray } from 'drizzle-orm';
import { db } from '#lib/db';
import { haConnections, haGrants, lists } from '#lib/db/schema';
import { authGuard } from '#lib/auth/middleware';
import { generateId, now } from '#lib/auth';
import { digest, failure, grants, limited, only, readBody, validId } from '#lib/server/ha/access';
import { closeStreams } from '#lib/server/ha/events';

const handle: RequestHandler = async event => {
	const { request } = event;
	const { error, user } = authGuard(event);
	if (error || !user) return failure(401, 'unauthorized');
	if (user.mustChangePassword || request.headers.get('x-groly-user') !== user.id) return failure(403, 'forbidden');
	if (limited('manage:' + user.id, 60)) return failure(429, 'rate_limit');

	const body = request.method === 'POST' ? await readBody(request) : null;
	if (body) {
		const fresh = authGuard(event).user;
		if (fresh?.id !== user.id || fresh.mustChangePassword) return failure(401, 'unauthorized');
	}

	return db.transaction(() => {
		const owned = db.select({ id: lists.id, name: lists.name }).from(lists)
			.where(and(eq(lists.ownerId, user.id), eq(lists.kind, 'shopping'))).all();
		const current = db.select({ id: haConnections.id, revision: haConnections.revision,
			lastConfirmedAt: haConnections.lastConfirmedAt })
			.from(haConnections).where(eq(haConnections.ownerId, user.id)).get();
		if (request.method !== 'POST') return Response.json({
			owned, connection: current ? { ...current,
				active: current.lastConfirmedAt !== null && now() - current.lastConfirmedAt < 25 * 60,
				listIds: grants(user.id, current.id).map(l => l.id) } : null
		});
		const invalid = failure(400, 'invalid');
		if (!body) return invalid;
		const { action, listIds } = body;
		if (action !== 'create') {
			if (!current || body.id !== current.id) return failure(404, 'missing');
			if (current.revision !== body.revision) return failure(409, 'changed');
			if (action === 'revoke' || action === 'rotate') {
				if (!only(body, 'action', 'id', 'revision')) return invalid;
				closeStreams(current.id);
				if (action === 'revoke') {
					db.delete(haConnections).where(eq(haConnections.id, current.id)).run();
					return Response.json({ ok: true });
				}
				const key = 'groly_ha_' + generateId(43);
				db.update(haConnections).set({ digest: digest(key), lastConfirmedAt: null, revision: current.revision + 1 })
					.where(eq(haConnections.id, current.id)).run();
				return Response.json({ key, id: current.id, revision: current.revision + 1 });
			}
			if (action !== 'update' || !only(body, 'action', 'id', 'revision', 'listIds')) return invalid;
		} else if (!only(body, 'action', 'listIds')) return invalid;
		if (!Array.isArray(listIds) || !listIds.every(validId)
			|| new Set(listIds).size !== listIds.length) return invalid;
		if (!listIds.every(id => owned.some(l => l.id === id))) return failure(403, 'forbidden');
		if (action === 'create') {
			if (!listIds.length) return invalid;
			if (current) return failure(409, 'changed');
		}
		const id = current?.id ?? generateId();
		let key;
		if (current) {
			closeStreams(id);
			db.update(haConnections).set({ revision: current.revision + 1 }).where(eq(haConnections.id, id)).run();
			db.delete(haGrants).where(and(eq(haGrants.connectionId, id),
				notInArray(haGrants.listId, listIds))).run();
		} else {
			key = 'groly_ha_' + generateId(43);
			db.insert(haConnections).values({ id, ownerId: user.id, digest: digest(key) }).run();
		}
		const revision = (current?.revision ?? 0) + 1;
		for (const listId of listIds) {
			db.insert(haGrants).values({ connectionId: id, listId, grantRevision: revision }).onConflictDoNothing().run();
		}
		return Response.json({ id, key, revision });
	}, { behavior: request.method === 'POST' ? 'immediate' : 'deferred' });
};
export const GET = handle;
export const POST = handle;
