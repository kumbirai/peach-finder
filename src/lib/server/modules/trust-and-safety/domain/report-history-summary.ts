export type ReportHistoryStatus = 'open' | 'dismissed' | 'acted';

/** One sentence for the queue row, counting every earlier report including ones still open. */
export function historySummaryLabel(statuses: ReportHistoryStatus[]): string {
	if (statuses.length === 0) return 'No earlier reports';
	const open = statuses.filter((status) => status === 'open').length;
	const acted = statuses.filter((status) => status === 'acted').length;
	const dismissed = statuses.filter((status) => status === 'dismissed').length;
	const parts: string[] = [];
	if (open > 0) parts.push(`${open} open`);
	if (acted > 0) parts.push(`${acted} acted on`);
	if (dismissed > 0) parts.push(`${dismissed} dismissed`);
	return parts.length > 0 ? `Earlier reports: ${parts.join(', ')}` : 'No earlier reports';
}
