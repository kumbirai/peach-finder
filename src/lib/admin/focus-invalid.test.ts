import { describe, expect, it, vi } from 'vitest';
import { focusFirstInvalid } from './focus-invalid';

describe('focusFirstInvalid', () => {
	it('focuses the first invalid control', () => {
		const input = { focus: vi.fn() };
		const root = {
			querySelector: (selector: string) => (selector === '[aria-invalid="true"]' ? input : null)
		} as unknown as ParentNode;
		focusFirstInvalid(root);
		expect(input.focus).toHaveBeenCalledOnce();
	});

	it('does nothing when no control is invalid', () => {
		const root = { querySelector: () => null } as unknown as ParentNode;
		expect(() => focusFirstInvalid(root)).not.toThrow();
	});
});
