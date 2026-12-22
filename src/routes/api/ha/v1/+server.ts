import type { RequestHandler } from './$types';
import { db } from '#lib/db';
import { authenticate, authorize, failure, readBody } from '#lib/server/ha/access';
import { mutate, snapshot } from '#lib/server/ha/sync';

export const GET: RequestHandler = ({ request, getClientAddress }) => {
	const auth = authorize(request, getClientAddress());
	if (auth instanceof Response) return auth;
	return db.transaction(() => snapshot(auth.connection));
};

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const auth = authorize(request, getClientAddress());
	if (auth instanceof Response) return auth;
	const body = await readBody(request);
	if (!body) return failure(400, 'invalid');
	return db.transaction(() => {
		const current = authenticate(auth.hash);
		return current ? mutate(current, body) : failure(401, 'unauthorized');
	}, { behavior: 'immediate' });
};
