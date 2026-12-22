import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '#lib/db';
import { haConnections, haGrants, lists, users } from '#lib/db/schema';

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const failure = (status: number, error: string) => Response.json({ error }, { status });
export const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
export type Body = Record<string, unknown>;
export const only = (body: Body, ...keys: string[]) => Object.keys(body).every(key => keys.includes(key));

export async function readBody(request: Request): Promise<Body | null> {
	if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return null;
	const reader = request.body?.getReader();
	if (!reader) return null;
	try {
		const bytes = new Uint8Array(16384);
		let size = 0;
		while (true) {
			const { value, done } = await reader.read();
			if (done) break;
			if (size + value.length > bytes.length) {
				void reader.cancel().catch(() => {});
				return null;
			}
			bytes.set(value, size);
			size += value.length;
		}
		const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)));
		return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
	} catch { return null; }
}

let minute = 0;
const counts = new Map<string, number>();
export function limited(key: string, limit: number) {
	const current = Math.floor(Date.now() / 60000);
	if (minute !== current) { counts.clear(); minute = current; }
	if (!counts.has(key) && counts.size >= 4096) return true;
	const count = (counts.get(key) ?? 0) + 1;
	counts.set(key, count);
	return count > limit;
}

export function grants(ownerId: string, connectionId: string) {
	return db.select({ id: lists.id, name: lists.name, grantRevision: haGrants.grantRevision }).from(lists)
		.innerJoin(haGrants, eq(lists.id, haGrants.listId))
		.where(and(eq(haGrants.connectionId, connectionId), eq(lists.ownerId, ownerId), eq(lists.kind, 'shopping'))).all();
}

export function authenticate(hash: string) {
	return db.select({
		id: haConnections.id, ownerId: haConnections.ownerId,
		revision: haConnections.revision, username: users.username
	}).from(haConnections).innerJoin(users, eq(users.id, haConnections.ownerId))
		.where(and(eq(haConnections.digest, hash), eq(users.mustChangePassword, false))).get();
}
export type Connection = NonNullable<ReturnType<typeof authenticate>>;

export function authorize(request: Request, address: string) {
	const key = request.headers.get('authorization')?.match(/^Bearer (groly_ha_[A-Za-z0-9_-]{43})$/)?.[1];
	const hash = key && digest(key);
	const connection = hash && authenticate(hash);
	if (!connection || request.headers.has('cookie')) {
		return limited('ip:' + address, 30) ? failure(429, 'rate_limit') : failure(401, 'unauthorized');
	}
	if (limited(connection.id, 180)) return failure(429, 'rate_limit');
	return { hash, connection };
}
