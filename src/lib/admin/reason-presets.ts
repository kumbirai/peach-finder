export const IDENTITY_REJECT_PRESETS = [
	'Photo is blurry',
	"Selfie doesn't match the ID",
	'Document expired'
] as const;

export const REPORT_REASON_PRESETS = [
	'Profile photos are not of the provider',
	'The messages break the safety rules',
	'This looks like a scam'
] as const;

export const MODERATION_REASON_PRESETS = [
	'Photos are not of the provider',
	'Safety concern after review',
	'Spam or scam'
] as const;
