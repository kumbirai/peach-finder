import { describe, expect, it } from 'vitest';
import { openDetailsInitially } from './open-details-initially';

describe('openDetailsInitially', () => {
	it('leaves a closed disclosure closed until a deep link asks it to open', () => {
		const node = { open: false } as HTMLDetailsElement;
		const handle = openDetailsInitially(node, false);
		expect(node.open).toBe(false);
		handle.update(false);
		expect(node.open).toBe(false);
		handle.update(true);
		expect(node.open).toBe(true);
	});

	it('does not close a disclosure the reader opened', () => {
		const node = { open: false } as HTMLDetailsElement;
		const handle = openDetailsInitially(node, false);
		node.open = true;
		handle.update(false);
		expect(node.open).toBe(true);
	});

	it('opens immediately when the row is the deep-linked report', () => {
		const node = { open: false } as HTMLDetailsElement;
		openDetailsInitially(node, true);
		expect(node.open).toBe(true);
	});
});
