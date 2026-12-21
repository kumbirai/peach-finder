import { SITE_NAME } from './site';

export function buildAreaLandingTitle(areaName: string): string {
	return `Massage therapists in ${areaName} — ${SITE_NAME}`;
}

export function buildAreaLandingDescription(areaName: string): string {
	return `Browse independent massage therapists in ${areaName}. See who's available now, compare profiles, and message directly.`;
}
