export type ItemMoveChanges = { name?: string; quantityInfo?: string | null; categoryOverride?: string | null };

export type ItemMoveFailure = 'source_unavailable' | 'target_unavailable' | 'item_changed' | 'invalid_move';

export type ItemMoveListCounts = { id: string; updatedAt: number; openCount: number; totalCount: number };

export function canWriteShoppingList(list: { kind?: string; ownerId: string; userPermission?: string } | undefined, userId: string): boolean {
	return !!list && (list.kind ?? 'shopping') === 'shopping' &&
		(list.ownerId === userId || list.userPermission === 'owner' || list.userPermission === 'write');
}
