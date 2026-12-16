/** Settings that must exist before a production process reports readiness. */
export const PRODUCTION_REQUIRED_ENV = [
	'DATABASE_URL',
	'PHONE_PEPPER',
	'TOTP_ENCRYPTION_KEY'
] as const;

export type ProductionEnvName = (typeof PRODUCTION_REQUIRED_ENV)[number];

export function missingProductionConfig(
	env: Record<string, string | undefined> = process.env
): ProductionEnvName[] {
	if (env.NODE_ENV !== 'production') return [];
	return PRODUCTION_REQUIRED_ENV.filter((name) => !env[name]?.trim());
}

/** Fail closed before the server accepts traffic when production secrets are absent. */
export function assertProductionConfig(
	env: Record<string, string | undefined> = process.env
): void {
	const missing = missingProductionConfig(env);
	if (missing.length === 0) return;
	throw new Error(
		`Missing required production settings: ${missing.join(', ')}. Set them in the deployment environment before starting the server.`
	);
}
