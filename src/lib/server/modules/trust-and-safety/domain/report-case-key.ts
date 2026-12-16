export type ReportCaseKeyInput = {
	targetType: string;
	targetId: string;
	reporterId: string;
	metadata: unknown;
};

function reviewPart(metadata: unknown): 'reply' | 'review' {
	return (metadata as { part?: unknown } | null)?.part === 'reply' ? 'reply' : 'review';
}

/**
 * One case is one decision against one party. A thread report targets the participant who
 * is not the reporter, so two-person threads split by reporter. A review report targets
 * either the seeker's review or the provider's reply, which have different authors.
 */
export function reportCaseKey(row: ReportCaseKeyInput): string {
	if (row.targetType === 'thread') return `thread:${row.targetId}:by:${row.reporterId}`;
	if (row.targetType === 'review') return `review:${row.targetId}:${reviewPart(row.metadata)}`;
	return `${row.targetType}:${row.targetId}`;
}
