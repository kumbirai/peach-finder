/**
 * Svelte action that reports a broken <img> so callers can swap in a
 * placeholder. A plain `onerror` handler misses images that already failed
 * from the browser's cache before the listener attaches, so this also
 * checks `complete`/`naturalWidth` synchronously on mount.
 */
export function detectImageError(node: HTMLImageElement, onError: () => void) {
	function check(): void {
		if (node.complete && node.naturalWidth === 0) {
			onError();
		}
	}

	check();
	node.addEventListener('error', onError);

	return {
		destroy() {
			node.removeEventListener('error', onError);
		}
	};
}
