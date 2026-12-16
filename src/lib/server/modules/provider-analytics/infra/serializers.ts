export function formatCount(n: number): string {
	return n < PRIVACY_FLOOR ? `< ${PRIVACY_FLOOR}` : String(n);
}

export type MetricTrendPoint = {
	date: string;
	value: string;
};

export type MetricComparison = {
	priorTotal: string;
	changeLabel: string;
	/** `insufficient` while the current count is shown bucketed ("< 5"): no trend is claimed. */
	direction: 'up' | 'down' | 'flat' | 'insufficient';
};

const PRIVACY_FLOOR = 5;

export type DashboardMetricView = {
	currentTotal: string;
	trend: MetricTrendPoint[];
	priorPeriodComparison: MetricComparison;
};

export type MostSearchedServiceView = {
	tagId: string;
	tag: string;
	demandRank: number;
	isMine: boolean;
};

export type ProviderDashboardView = {
	rangeDays: 7 | 30 | 90;
	profileViews: DashboardMetricView;
	searchAppearances: DashboardMetricView;
	contactRequests: DashboardMetricView;
	mostSearchedServices: MostSearchedServiceView[];
	chartAnnotations: ChartAnnotationsView;
	definitions: {
		profileView: string;
		searchAppearance: string;
		contactRequest: string;
	};
};

export type ChartAnnotationType = 'went_available' | 'featured';

export type ChartAnnotationMarker = {
	date: string;
	type: ChartAnnotationType;
	label: string;
};

export type ChartAnnotationSummary = {
	type: ChartAnnotationType;
	label: string;
};

export type ChartAnnotationsView = {
	summaries: ChartAnnotationSummary[];
	markers: ChartAnnotationMarker[];
};

export function buildComparison(currentCount: number, priorCount: number): MetricComparison {
	// A bucketed value next to "Up from prior period" reads as a contradiction (H-11).
	if (currentCount < PRIVACY_FLOOR) {
		return {
			priorTotal: formatCount(priorCount),
			changeLabel: 'Too few to compare yet',
			direction: 'insufficient'
		};
	}
	if (currentCount === priorCount) {
		return {
			priorTotal: formatCount(priorCount),
			changeLabel: 'Same as prior period',
			direction: 'flat'
		};
	}
	// Privacy floor: percentages derived from sub-floor counts would leak 1–4 (FR-ANLY-03).
	if (priorCount < PRIVACY_FLOOR) {
		return {
			priorTotal: formatCount(priorCount),
			changeLabel: currentCount > priorCount ? 'Up from prior period' : 'Down from prior period',
			direction: currentCount > priorCount ? 'up' : 'down'
		};
	}
	const pct = Math.round(((currentCount - priorCount) / priorCount) * 100);
	if (pct > 0) {
		return {
			priorTotal: formatCount(priorCount),
			changeLabel: `Up ${pct}% vs prior period`,
			direction: 'up'
		};
	}
	return {
		priorTotal: formatCount(priorCount),
		changeLabel: `Down ${Math.abs(pct)}% vs prior period`,
		direction: 'down'
	};
}

export function buildTrendPoints(
	dailyCounts: Array<{ day: string; count: number }>
): MetricTrendPoint[] {
	return dailyCounts.map((point) => ({
		date: point.day,
		value: formatCount(point.count)
	}));
}
