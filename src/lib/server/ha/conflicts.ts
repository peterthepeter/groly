import { eq } from 'drizzle-orm';
import { db } from '#lib/db';
import { haDeletions, haEdits, haGrants, type items } from '#lib/db/schema';

type Item = typeof items.$inferSelect;

// Only consecutive HA writes may be superseded by a delayed Groly edit.
// Any intervening native write breaks the chain.
export function integrationBase(item: Item) {
	const edit = db.select().from(haEdits).where(eq(haEdits.itemId, item.id)).get();
	return edit?.version === item.updatedAt ? edit.base : item.updatedAt;
}

export function recordDeletion(item: Item) {
	if (!db.select().from(haGrants).where(eq(haGrants.listId, item.listId)).get()) return;
	db.insert(haDeletions).values({ itemId: item.id, listId: item.listId, version: item.updatedAt })
		.onConflictDoUpdate({ target: [haDeletions.listId, haDeletions.itemId], set: { version: item.updatedAt } }).run();
}
