/** Browser web push is not wired end-to-end until VAPID keys and dispatch exist (PF-22). */
export function isBrowserPushDeliveryConfigured(): boolean {
	const publicKey = process.env.PUBLIC_VAPID_KEY?.trim();
	const secretKey = process.env.VAPID_SECRET_KEY?.trim();
	return Boolean(publicKey && secretKey);
}
