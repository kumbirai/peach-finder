import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AVAILABILITY_SAVE_ERROR, settleAvailabilityToggle } from './settle-availability-toggle';

describe('settleAvailabilityToggle', () => {
	it('keeps the optimistic override until the form update finishes', async () => {
		let release: () => void = () => {};
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		let finished = false;

		const pending = settleAvailabilityToggle({
			resultType: 'success',
			applyResult: () => gate
		}).then((settled) => {
			finished = true;
			return settled;
		});

		await Promise.resolve();
		expect(finished).toBe(false);

		release();
		await expect(pending).resolves.toEqual({ override: null, errorMessage: null });
		expect(finished).toBe(true);
	});

	it('drops the override so server state (and expiry) drives the control after a failure', async () => {
		let applied = false;
		const settled = await settleAvailabilityToggle({
			resultType: 'failure',
			applyResult: async () => {
				applied = true;
			}
		});

		expect(applied).toBe(false);
		expect(settled).toEqual({
			override: null,
			errorMessage: AVAILABILITY_SAVE_ERROR
		});
	});
});

describe('AvailabilityToggle optimistic save', () => {
	it('publishes availability on data-available and applies settlement after the form update', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/lib/components/provider/AvailabilityToggle.svelte'),
			'utf8'
		);

		expect(source).toContain('data-available={live}');
		expect(source).toContain('data-testid="availability-toggle"');
		expect(source).not.toContain('aria-checked');
		expect(source).toMatch(/const settled = await settleAvailabilityToggle\(/);
		expect(source).toMatch(/userOverride = settled\.override;/);
		expect(source).toMatch(/if \(saving\) \{\s*cancel\(\);/);
	});
});
