<script lang="ts">
	import BrandIcon from '$lib/components/BrandIcon.svelte';
	import type { VerificationOwnerStatus } from '$lib/server/modules/trust-and-safety/domain/verification-status';

	let {
		status,
		rejectionReason = null
	}: {
		status: VerificationOwnerStatus;
		rejectionReason?: string | null;
	} = $props();

	const copy = $derived.by(() => {
		switch (status) {
			case 'pending':
				return {
					className: 'pending',
					text: 'Your documents are under review. We will email you when there is an outcome — usually within 2–3 business days. Your profile stays live the whole time.'
				};
			case 'approved':
				return {
					className: 'approved',
					text: 'Your identity is verified. The badge appears on your public profile when seekers view it.'
				};
			case 'rejected':
				return {
					className: 'rejected',
					text: rejectionReason
						? `Your last submission was not approved: ${rejectionReason} You can upload new documents and submit again below.`
						: 'Your last submission was not approved. Upload new documents and submit again below.'
				};
			default:
				return {
					className: 'neutral',
					text: 'No submission yet. Submit your government ID photo and a selfie below to start review.'
				};
		}
	});
</script>

<div
	class="banner {copy.className}"
	data-testid="verification-status-banner"
	data-status={status}
	role="status"
>
	<BrandIcon
		name={status === 'approved' ? 'verified' : status === 'rejected' ? 'report' : 'duration'}
		size={20}
		class="status-icon"
	/>
	<span>{copy.text}</span>
</div>

<style>
	.banner {
		display: flex;
		gap: var(--space-sm);
		align-items: flex-start;
		padding: var(--space-md);
		border-radius: 14px;
		font-size: 0.9375rem;
		line-height: 1.5;
	}
	.banner :global(.status-icon) {
		flex-shrink: 0;
		margin-top: 2px;
	}
	.neutral,
	.pending {
		background: var(--color-blush);
		color: var(--color-ink);
	}
	.neutral :global(.status-icon),
	.pending :global(.status-icon) {
		color: var(--color-peach-deep);
	}
	.approved {
		background: var(--color-blush);
		color: var(--color-ink);
	}
	.rejected {
		background: var(--color-error-surface);
		color: var(--color-ink);
	}
	.rejected :global(.status-icon) {
		color: var(--color-error);
	}
</style>
