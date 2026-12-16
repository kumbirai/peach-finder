/** Browser tab title for an admin screen, with an optional queue count. */
export function adminDocumentTitle(section: string, count?: number): string {
	const prefix = count == null ? '' : `(${count}) `;
	return `${prefix}${section} — Peach Finder Admin`;
}
