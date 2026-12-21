/** SvelteKit `use:enhance` helper: one POST in flight, paired with `Button` `loading`. */
export function enhanceWhileSubmitting(setSubmitting: (value: boolean) => void) {
	return () => {
		setSubmitting(true);
		return async ({ update }: { update: () => Promise<void> }) => {
			try {
				await update();
			} finally {
				setSubmitting(false);
			}
		};
	};
}
