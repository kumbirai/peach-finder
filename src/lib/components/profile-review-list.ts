/** Reviews are page content. The first paint uses the loaded list; a later effect must not be required to show them. */
export function initialProfileReviews<T>(
	reviews: readonly T[],
	nextCursor: string | null | undefined
): { items: T[]; cursor: string | null } {
	return { items: [...reviews], cursor: nextCursor ?? null };
}

export type LoadedReviewSync<T> = { items: T[]; cursor: string | null };

/**
 * Replace the on-screen list only when the server's first page changed.
 * Reviews the visitor already loaded stay put when that page is the same.
 */
export function syncLoadedReviews<T extends { id: string }>(
	loaded: readonly T[],
	server: readonly T[],
	serverCursor: string | null
): LoadedReviewSync<T> | null {
	const loadedIds = loaded.map((item) => item.id);
	const serverIds = server.map((item) => item.id);
	if (serverIds.length === 0) {
		if (loadedIds.length === 0) return null;
		return { items: [], cursor: serverCursor };
	}
	if (
		loadedIds.length >= serverIds.length &&
		serverIds.every((id, index) => loadedIds[index] === id)
	) {
		return null;
	}
	return { items: [...server], cursor: serverCursor };
}

/**
 * Move the on-screen reviews to the profile now shown.
 * A different profile always starts from that profile's first page.
 */
export function nextLoadedReviews<T extends { id: string }>(input: {
	profileId: string;
	items: readonly T[];
	nextProfileId: string;
	server: readonly T[];
	serverCursor: string | null;
}): ({ profileId: string } & LoadedReviewSync<T>) | null {
	if (input.nextProfileId !== input.profileId) {
		return {
			profileId: input.nextProfileId,
			items: [...input.server],
			cursor: input.serverCursor
		};
	}
	const synced = syncLoadedReviews(input.items, input.server, input.serverCursor);
	if (!synced) return null;
	return { profileId: input.profileId, ...synced };
}
