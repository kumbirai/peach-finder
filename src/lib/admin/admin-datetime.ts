import { PLATFORM_TIME_ZONE } from '../format-datetime';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function toDate(value: string | Date): Date {
	return value instanceof Date ? value : new Date(value);
}

function partValue(bag: Record<string, string>, key: string): string {
	return bag[key] ?? '';
}

function sastParts(date: Date): {
	day: string;
	month: string;
	year: string;
	hour: string;
	minute: string;
} {
	const bag: Record<string, string> = {};
	for (const part of new Intl.DateTimeFormat('en-GB', {
		timeZone: PLATFORM_TIME_ZONE,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).formatToParts(date)) {
		if (part.type !== 'literal') bag[part.type] = part.value;
	}
	const monthNumber = partValue(bag, 'month');
	return {
		day: String(Number(partValue(bag, 'day'))),
		month: MONTHS[Number(monthNumber) - 1] ?? monthNumber,
		year: partValue(bag, 'year'),
		hour: partValue(bag, 'hour'),
		minute: partValue(bag, 'minute')
	};
}

/** Absolute admin timestamps in South African time, so queue age and history use one clock. */
export function formatAdminDateTime(value: string | Date): string {
	const date = toDate(value);
	if (Number.isNaN(date.getTime())) return 'Unknown time';
	const parts = sastParts(date);
	return `${parts.day} ${parts.month} ${parts.year}, ${parts.hour}:${parts.minute} SAST`;
}

export function formatAdminDate(value: string | Date): string {
	const date = toDate(value);
	if (Number.isNaN(date.getTime())) return 'Unknown date';
	const parts = sastParts(date);
	return `${parts.day} ${parts.month} ${parts.year}`;
}
