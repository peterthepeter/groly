import type { RequestHandler } from './$types';
import { authorize } from '#lib/server/ha/access';
import { events } from '#lib/server/ha/events';

export const GET: RequestHandler = ({ request, getClientAddress }) => {
	const auth = authorize(request, getClientAddress());
	if (auth instanceof Response) return auth;
	return events(auth.hash, auth.connection, request.signal);
};
