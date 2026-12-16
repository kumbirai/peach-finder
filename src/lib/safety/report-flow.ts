export const REPORT_REASON_OPTIONS = [
	{ value: 'safety_concern', label: 'Safety concern' },
	{ value: 'fake_profile_photos', label: 'Fake profile or photos' },
	{ value: 'harassment', label: 'Harassment' },
	{ value: 'spam_scam', label: 'Spam or scam' },
	{ value: 'other', label: 'Other' }
] as const;

export type ReportReasonValue = (typeof REPORT_REASON_OPTIONS)[number]['value'];

export const PROFILE_REPORT_INTRO =
	'Our safety team reviews every report. To also stop messages, block this person.';

export const PROFILE_REPORT_SUCCESS_COPY =
	'Report submitted. The safety team will review this profile.';

export const THREAD_REPORT_SUCCESS_COPY =
	'Report submitted. The safety team will review this conversation.';

export function reportReasonLabels(): string[] {
	return REPORT_REASON_OPTIONS.map((option) => option.label);
}
