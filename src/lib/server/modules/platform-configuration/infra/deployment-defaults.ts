import { Err, Ok, type Result } from '../../../shared/result';
import {
	CONFIG_DEFAULTS,
	ConfigRegistry,
	DEPLOYMENT_DEFAULT_KEYS,
	validateCrossKeys,
	type ConfigSnapshot,
	type ConfigValue,
	type DeploymentDefaultKey
} from '../domain/config-registry';

type DeploymentDefaultSource = { envName: string; description: string };

export const DEPLOYMENT_DEFAULT_SOURCES: { [K in DeploymentDefaultKey]: DeploymentDefaultSource } =
	{
		'listing-billing.listing_price_cents': {
			envName: 'BILLING_DEFAULT_LISTING_PRICE_CENTS',
			description: 'monthly listing price in whole ZAR cents'
		},
		'listing-billing.featuring_price_cents': {
			envName: 'BILLING_DEFAULT_FEATURING_PRICE_CENTS',
			description: 'monthly featuring price in whole ZAR cents'
		}
	};

export type DeploymentEnv = Record<string, string | undefined>;

function parseDeploymentDefault<K extends DeploymentDefaultKey>(
	key: K,
	env: DeploymentEnv
): Result<ConfigValue<K>, string> {
	const { envName, description } = DEPLOYMENT_DEFAULT_SOURCES[key];
	const raw = env[envName]?.trim();
	if (!raw) {
		return Err(`${envName} is not set (${description}).`);
	}
	if (!/^\d+$/.test(raw)) {
		return Err(`${envName} must be ${description}, not "${raw}".`);
	}
	const parsed = ConfigRegistry[key].safeParse(Number(raw));
	if (!parsed.success) {
		return Err(`${envName} is out of range for ${key}.`);
	}
	return Ok(parsed.data as ConfigValue<K>);
}

/**
 * The full set of values a fresh platform starts with: built-in defaults plus the commercial
 * settings the deployment supplies. Reports every missing or malformed setting at once.
 */
export function resolveSeedConfig(env: DeploymentEnv): Result<ConfigSnapshot, string[]> {
	const issues: string[] = [];
	const supplied: Partial<{ [K in DeploymentDefaultKey]: ConfigValue<K> }> = {};
	for (const key of DEPLOYMENT_DEFAULT_KEYS) {
		const result = parseDeploymentDefault(key, env);
		if (result.ok) {
			supplied[key] = result.value;
		} else {
			issues.push(result.error);
		}
	}
	if (issues.length > 0) {
		return Err(issues);
	}
	const snapshot = { ...CONFIG_DEFAULTS, ...supplied } as ConfigSnapshot;
	const crossKeyIssues = validateCrossKeys(snapshot);
	if (crossKeyIssues.length > 0) {
		return Err(crossKeyIssues.map((issue) => `${issue.path}: ${issue.message}`));
	}
	return Ok(snapshot);
}
