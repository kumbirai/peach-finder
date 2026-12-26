import { describe, expect, it } from 'vitest';
import { CONFIG_DEFAULTS, CONFIG_KEYS } from '../domain/config-registry';
import { DEPLOYMENT_DEFAULT_SOURCES, resolveSeedConfig } from './deployment-defaults';

const LISTING_ENV = DEPLOYMENT_DEFAULT_SOURCES['listing-billing.listing_price_cents'].envName;
const FEATURING_ENV = DEPLOYMENT_DEFAULT_SOURCES['listing-billing.featuring_price_cents'].envName;

function envWith(listing: string | undefined, featuring: string | undefined) {
	return { [LISTING_ENV]: listing, [FEATURING_ENV]: featuring };
}

describe('resolveSeedConfig', () => {
	it('reads the launch prices from the deployment', () => {
		const result = resolveSeedConfig(envWith('19900', '9900'));

		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value['listing-billing.listing_price_cents']).toBe(19_900);
		expect(result.value['listing-billing.featuring_price_cents']).toBe(9_900);
	});

	it('combines deployment prices with every built-in default', () => {
		const result = resolveSeedConfig(envWith('25000', '0'));

		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(Object.keys(result.value).sort()).toEqual([...CONFIG_KEYS].sort());
		expect(result.value).toMatchObject(CONFIG_DEFAULTS);
		expect(result.value['listing-billing.featuring_price_cents']).toBe(0);
	});

	it('tolerates surrounding whitespace from env files', () => {
		const result = resolveSeedConfig(envWith(' 19900 ', '9900\n'));

		expect(result.ok && result.value['listing-billing.listing_price_cents']).toBe(19_900);
	});

	it('names every missing price at once instead of guessing one', () => {
		const result = resolveSeedConfig({});

		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.error).toEqual([
			`${LISTING_ENV} is not set (monthly listing price in whole ZAR cents).`,
			`${FEATURING_ENV} is not set (monthly featuring price in whole ZAR cents).`
		]);
	});

	it('treats an empty value as missing', () => {
		const result = resolveSeedConfig(envWith('', '9900'));

		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.error).toEqual([
			`${LISTING_ENV} is not set (monthly listing price in whole ZAR cents).`
		]);
	});

	it.each(['R199', '199.00', '-100', '1e4', '19 900', 'abc'])(
		'rejects %j because prices are whole cents',
		(raw) => {
			const result = resolveSeedConfig(envWith(raw, '9900'));

			expect(result.ok).toBe(false);
			if (result.ok) return;
			expect(result.error).toEqual([
				`${LISTING_ENV} must be monthly listing price in whole ZAR cents, not "${raw}".`
			]);
		}
	);

	it('rejects a value too large to be a safe integer', () => {
		const result = resolveSeedConfig(envWith('9'.repeat(20), '9900'));

		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.error).toEqual([
			`${LISTING_ENV} is out of range for listing-billing.listing_price_cents.`
		]);
	});
});
