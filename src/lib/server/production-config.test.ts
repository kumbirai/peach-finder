import { describe, expect, it } from 'vitest';
import { assertProductionConfig, missingProductionConfig } from './production-config';

describe('production configuration', () => {
	it('does not require deployment secrets outside production', () => {
		expect(missingProductionConfig({ NODE_ENV: 'development' })).toEqual([]);
		expect(() => assertProductionConfig({ NODE_ENV: 'test' })).not.toThrow();
	});

	it('names every missing production secret before the process is ready', () => {
		const env = { NODE_ENV: 'production', DATABASE_URL: 'postgres://localhost/peach' };
		expect(missingProductionConfig(env)).toEqual(['PHONE_PEPPER', 'TOTP_ENCRYPTION_KEY']);
		expect(() => assertProductionConfig(env)).toThrow(/PHONE_PEPPER/);
		expect(() => assertProductionConfig(env)).toThrow(/TOTP_ENCRYPTION_KEY/);
	});

	it('accepts a production environment once the required settings are present', () => {
		expect(
			missingProductionConfig({
				NODE_ENV: 'production',
				DATABASE_URL: 'postgres://localhost/peach',
				PHONE_PEPPER: 'pepper',
				TOTP_ENCRYPTION_KEY: 'a'.repeat(44)
			})
		).toEqual([]);
	});
});
