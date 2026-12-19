export type ReportsQueueFilter = {
	reason: string | null;
	sort: 'oldest' | 'newest' | 'severity';
	search: string;
};

/** Pagination link for the open-reports queue. Page 1 and the default sort stay off the query string. */
export function reportsQueuePageHref(filter: ReportsQueueFilter, pageNumber: number): string {
	const params = new URLSearchParams();
	if (filter.reason) params.set('reason', filter.reason);
	if (filter.sort !== 'oldest') params.set('sort', filter.sort);
	if (filter.search) params.set('q', filter.search);
	if (pageNumber > 1) params.set('page', String(pageNumber));
	const query = params.toString();
	return query ? `/admin/reports?${query}` : '/admin/reports';
}

/** Drops reason and search, and keeps a non-default sort. */
export function reportsQueueClearHref(sort: ReportsQueueFilter['sort']): string {
	return reportsQueuePageHref({ reason: null, sort, search: '' }, 1);
}

/** Leave the moderation picker while keeping queue filters (PF-16). */
export function reportsQueueWithoutActHref(
	filter: ReportsQueueFilter,
	pageNumber: number
): string {
	return reportsQueuePageHref(filter, pageNumber);
}
