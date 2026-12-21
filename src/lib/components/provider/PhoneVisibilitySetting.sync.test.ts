import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('PhoneVisibilitySetting server sync', () => {
	it('does not mark server props synced before invalidate completes after a successful save', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/lib/components/provider/PhoneVisibilitySetting.svelte'),
			'utf8'
		);
		expect(source).toMatch(/if \(saving\) return;/);
		expect(source).not.toMatch(/syncedPhoneVisible = next;\s*savedMessage = next/s);
		expect(source).toMatch(/await invalidateAll\(\)/);
		expect(source).toMatch(/type="button"/);
		expect(source).toMatch(/onclick=\{\(\) => \{\s*void handleToggle\(\)/);
	});
});
