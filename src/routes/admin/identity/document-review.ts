export type DocumentReviewClick = 'open' | 'ignore';

/** Opening documents is idempotent. A second click while the panel is open or loading must not close it. */
export function documentReviewClick(input: {
	openCaseId: string | null;
	loadingCaseId: string | null;
	caseId: string;
}): DocumentReviewClick {
	if (input.openCaseId === input.caseId || input.loadingCaseId === input.caseId) return 'ignore';
	return 'open';
}
