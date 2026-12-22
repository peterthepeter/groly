import type { RequestHandler } from './$types';
import { eq } from 'drizzle-orm';
import { now } from '#lib/auth';
import { db } from '#lib/db';
import { haConnections } from '#lib/db/schema';
import { authenticate, authorize, failure, only, readBody, validId } from '#lib/server/ha/access';

// The client acknowledges a validated snapshot. Reading data alone is only a probe.
export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const auth = authorize(request, getClientAddress());
	if (auth instanceof Response) return auth;
	const body = await readBody(request);
	if (!body || !only(body, 'connectionId', 'revision') || !validId(body.connectionId)
		|| !Number.isSafeInteger(body.revision)) return failure(400, 'invalid');
	return db.transaction(() => {
		const current = authenticate(auth.hash);
		if (!current) return failure(401, 'unauthorized');
		if (current.id !== body.connectionId || current.revision !== body.revision) return failure(409, 'conflict');
		const lastConfirmedAt = now();
		db.update(haConnections).set({ lastConfirmedAt }).where(eq(haConnections.id, current.id)).run();
		return Response.json({ apiVersion: 1, connectionId: current.id, revision: current.revision, lastConfirmedAt });
	}, { behavior: 'immediate' });
};
