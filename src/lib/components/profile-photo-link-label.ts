/** Accessible name for a result photo — stable while portraits load (PF-08). */
export function profilePhotoLinkLabel(displayName: string, captionVisible: boolean): string {
	void captionVisible;
	return `View ${displayName}'s profile`;
}
