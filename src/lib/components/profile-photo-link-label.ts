/** Accessible name for a result photo — stable while portraits load (PF-08). */
export function profilePhotoLinkLabel(displayName: string, captionVisible: boolean): string {
	void captionVisible;
	return `View ${displayName}'s profile`;
}

/**
 * Placeholder initials are visible text inside the photo link. WCAG 2.5.3 requires
 * that text to be part of the accessible name (axe label-content-name-mismatch).
 */
export function profilePhotoAccessibleName(displayName: string, initials: string): string {
	const label = profilePhotoLinkLabel(displayName, true);
	const visible = initials.trim();
	if (!visible || label.includes(visible)) return label;
	return `${label}, ${visible}`;
}
