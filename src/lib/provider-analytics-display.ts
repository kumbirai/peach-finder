/** Privacy-safe sparkline height for a floored trend label (never reveals 1–4). */
export function sparklineValueFromTrendLabel(displayValue: string): number {
	const parsed = Number.parseInt(displayValue, 10);
	if (Number.isFinite(parsed)) return parsed;
	return 2;
}

export function hasEnoughTrendActivity(trend: ReadonlyArray<{ value: string }>): boolean {
	return trend.filter((point) => Number(point.value) >= 5).length >= 7;
}

/**
 * How a demanded tag relates to the provider: tagged, offered as a service but not tagged (so
 * seekers cannot find them for it, B-03), or not offered at all.
 */
export type DemandTagOwnership = 'mine' | 'offered_untagged' | 'missing';

export function demandTagOwnership(
	tagId: string,
	isMine: boolean,
	untaggedServiceTagIds: readonly string[]
): DemandTagOwnership {
	if (isMine) return 'mine';
	return untaggedServiceTagIds.includes(tagId) ? 'offered_untagged' : 'missing';
}

/** FR-ANLY-04 — client mirror of server demand-tag ownership labels (Never-Color-Alone). */
export function demandTagOwnershipLabel(ownership: DemandTagOwnership): string {
	switch (ownership) {
		case 'mine':
			return 'Your tag';
		case 'offered_untagged':
			return "You offer this service but haven't tagged it — add the tag so seekers can find you";
		case 'missing':
			return 'Not on your profile';
	}
}

export type ChartAnnotationMarkerView = {
	date: string;
	type: 'went_available' | 'featured';
	label: string;
};

/** Map an annotation date onto the sparkline x-axis (null when outside the trend window). */
export function sparklineMarkerX(
	markerDate: string,
	trendDates: string[],
	width: number
): number | null {
	const index = trendDates.indexOf(markerDate);
	if (index < 0) return null;
	if (trendDates.length <= 1) return width / 2;
	const step = width / (trendDates.length - 1);
	return index * step;
}

export function chartAnnotationMarkerSymbol(type: ChartAnnotationMarkerView['type']): string {
	return type === 'went_available' ? '●' : '◆';
}

export function chartAnnotationMarkerColor(type: ChartAnnotationMarkerView['type']): string {
	return type === 'went_available' ? 'var(--color-pine)' : 'var(--color-ink)';
}
