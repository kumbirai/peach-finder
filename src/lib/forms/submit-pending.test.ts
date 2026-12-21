import { describe, expect, it, vi } from 'vitest';
import { enhanceWhileSubmitting } from './submit-pending';

describe('enhanceWhileSubmitting', () => {
	it('toggles pending around update', async () => {
		const flags: boolean[] = [];
		const setSubmitting = (value: boolean) => flags.push(value);
		const submit = enhanceWhileSubmitting(setSubmitting);
		const update = vi.fn(async () => undefined);
		const onSubmit = submit();
		expect(onSubmit).toBeTypeOf('function');
		await onSubmit!({ update });
		expect(flags).toEqual([true, false]);
		expect(update).toHaveBeenCalledOnce();
	});
});
