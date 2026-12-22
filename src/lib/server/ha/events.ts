import { onListChange } from '#lib/server/userEvents';
import { authenticate, failure, grants, type Connection } from './access';

const streams = new Map<string, Set<() => void>>();
export function closeStreams(id: string) {
	for (const close of streams.get(id) ?? []) close();
}

export function events(hash: string, connection: Connection, signal: AbortSignal) {
	const { id, ownerId, revision } = connection;
	const active = streams.get(id) ?? new Set();
	if (active.size >= 3) return failure(429, 'rate_limit');
	const encoder = new TextEncoder();
	let close: () => void;
	const stream = new ReadableStream<Uint8Array>({
		start(controller) {
			let closed = false;
			let previous = '';
			function send(listId?: string) {
				try {
					if (closed) return;
					if (authenticate(hash)?.revision !== revision || !controller.desiredSize) return close();
					const allowed = grants(ownerId, id);
					const state = JSON.stringify(allowed);
					if (listId && !allowed.some(l => l.id === listId)) return;
					const message = previous !== state ? { type: 'refresh' } : listId ? { type: 'changed', listId } : null;
					previous = state;
					controller.enqueue(encoder.encode(message ? 'data: ' + JSON.stringify(message) + '\n\n' : ': keepalive\n\n'));
				} catch { close(); }
			}
			const unsubscribe = onListChange(send);
			const timer = setInterval(send, 15000);
			close = () => {
				if (closed) return;
				closed = true;
				clearInterval(timer);
				unsubscribe();
				active.delete(close);
				if (!active.size) streams.delete(id);
				signal.removeEventListener('abort', close);
				try { controller.close(); } catch { /* cancelled */ }
			};
			active.add(close);
			streams.set(id, active);
			signal.addEventListener('abort', close, { once: true });
			if (signal.aborted) close();
			else send();
		},
		cancel() { close(); }
	}, { highWaterMark: 32 });
	return new Response(stream, { headers: { 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' } });
}
