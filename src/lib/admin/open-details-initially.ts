type DetailsHandle = { update(open: boolean): void };

/**
 * Open a disclosure for a deep link without taking ownership of later toggles.
 * Assigning `open={false}` on each update closes a row the admin just opened
 * when evidence or another row re-renders the queue.
 */
export function openDetailsInitially(node: HTMLDetailsElement, open: boolean): DetailsHandle {
	if (open) node.open = true;
	return {
		update(next: boolean) {
			if (next) node.open = true;
		}
	};
}
