/**
 * Svelte action reporting whether `node` is currently inside the viewport.
 * Used to defer docking a fixed action bar until its reference element (e.g.
 * a page header) has scrolled out of view, so the bar can never render on
 * top of it on first paint or on short viewports.
 */
export function observeVisibility(node: Element, onChange: (visible: boolean) => void) {
	const observer = new IntersectionObserver(
		([entry]) => {
			onChange(entry?.isIntersecting ?? true);
		},
		{ threshold: 0 }
	);
	observer.observe(node);

	return {
		destroy() {
			observer.disconnect();
		}
	};
}
