import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('ProviderCard distance label', () => {
	it('uses discovery distance helper and aria-label on the distance row', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/lib/components/ProviderCard.svelte'),
			'utf8'
		);
		expect(source).toMatch(/formatDiscoveryDistanceLabel/);
		expect(source).toMatch(/aria-label=\{distanceLabel\}/);
		expect(source).toMatch(/Sponsored/);
		expect(source).toMatch(/title-verified/);
	});
});
