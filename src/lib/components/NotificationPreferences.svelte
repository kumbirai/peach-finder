<script lang="ts">
	import { untrack } from 'svelte';
	import Card from '$lib/components/Card.svelte';

	type PreferenceChannel = {
		id: string;
		label: string;
		enabled: boolean;
		mutable: boolean;
	};

	type PreferenceCategory = {
		id: string;
		label: string;
		description: string;
		essential: boolean;
		channels: PreferenceChannel[];
	};

	let {
		preferences
	}: {
		preferences: { categories: PreferenceCategory[] };
	} = $props();

	let categories = $state<PreferenceCategory[]>([]);
	let savingKey = $state<string | null>(null);
	let errorMessage = $state<string | null>(null);
	let savedMessage = $state<string | null>(null);
	let syncedParentCategories = $state<PreferenceCategory[] | null>(null);

	$effect(() => {
		const incoming = preferences.categories;
		untrack(() => {
			if (savingKey !== null) return;
			if (incoming === syncedParentCategories) return;
			categories = structuredClone(incoming) as PreferenceCategory[];
			syncedParentCategories = incoming;
		});
	});

	function toggleKey(categoryId: string, channelId: string): string {
		return `${categoryId}:${channelId}`;
	}

	function findChannel(categoryId: string, channelId: string): PreferenceChannel | undefined {
		return categories
			.find((category) => category.id === categoryId)
			?.channels.find((channel) => channel.id === channelId);
	}

	function setChannelEnabled(categoryId: string, channelId: string, enabled: boolean) {
		categories = categories.map((category) =>
			category.id !== categoryId
				? category
				: {
						...category,
						channels: category.channels.map((channel) =>
							channel.id === channelId ? { ...channel, enabled } : channel
						)
					}
		);
	}

	async function persistToggle(categoryId: string, channelId: string, next: boolean) {
		const key = toggleKey(categoryId, channelId);
		if (savingKey) return;

		const channel = findChannel(categoryId, channelId);
		if (!channel || !channel.mutable) return;

		const previous = channel.enabled;
		setChannelEnabled(categoryId, channelId, next);
		savingKey = key;
		errorMessage = null;
		savedMessage = null;

		try {
			const response = await fetch('/api/notifications/preferences', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					updates: [{ category: categoryId, channel: channelId, enabled: next }]
				})
			});

			if (!response.ok) {
				setChannelEnabled(categoryId, channelId, previous);
				const body = (await response.json()) as { error?: { message?: string } };
				errorMessage = body.error?.message ?? 'Could not save your notification setting.';
				return;
			}

			const body = (await response.json()) as {
				data: { categories: PreferenceCategory[] };
			};
			categories = structuredClone(body.data.categories);
			syncedParentCategories = preferences.categories;
			savedMessage = 'Notification preferences saved.';
		} catch {
			setChannelEnabled(categoryId, channelId, previous);
			errorMessage = 'Could not save your notification setting.';
		} finally {
			savingKey = null;
		}
	}

	async function handleToggle(categoryId: string, channelId: string) {
		const channel = findChannel(categoryId, channelId);
		if (!channel || !channel.mutable || savingKey) return;
		await persistToggle(categoryId, channelId, !channel.enabled);
	}

	/** Matrix columns in a stable order; a category only fills the channels it supports. */
	const CHANNEL_COLUMNS = [
		{ id: 'push', label: 'Push' },
		{ id: 'email', label: 'Email' },
		{ id: 'in_app', label: 'In-app' }
	] as const;

	const optionalCategories = $derived(categories.filter((category) => !category.essential));
	const essentialLabels = $derived(
		categories.filter((category) => category.essential).map((category) => category.label)
	);
	const visibleChannelColumns = $derived(
		CHANNEL_COLUMNS.filter((column) =>
			optionalCategories.some((category) =>
				category.channels.some((channel) => channel.id === column.id)
			)
		)
	);
</script>

<section class="notifications" aria-labelledby="notifications-heading">
	<h2 id="notifications-heading" class="title">Notifications</h2>
	<Card>
		<p class="body hint">Choose how we reach you for each kind of update.</p>

		<table class="matrix">
			<caption class="visually-hidden">Notification channels for each update</caption>
			<thead>
				<tr>
					<th scope="col" class="update-column">Update</th>
					{#each visibleChannelColumns as column (column.id)}
						<th scope="col" class="channel-column">{column.label}</th>
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each optionalCategories as category (category.id)}
					<tr>
						<th scope="row" class="category-cell">
							<span class="category-label" id={`category-${category.id}`}>{category.label}</span>
							<span class="category-description">{category.description}</span>
							<div class="mobile-channel-row">
								{#each category.channels as channel (channel.id)}
									<div class="mobile-channel">
										<span class="mobile-channel-label">{channel.label}</span>
										<button
											type="button"
											class="toggle"
											role="switch"
											aria-checked={channel.enabled}
											aria-label={`${category.label} by ${channel.label}`}
											disabled={savingKey === toggleKey(category.id, channel.id)}
											data-testid={`notif-toggle-mobile-${category.id}-${channel.id}`}
											onclick={() => void handleToggle(category.id, channel.id)}
										></button>
									</div>
								{/each}
							</div>
						</th>
						{#each visibleChannelColumns as column (column.id)}
							{@const channel = category.channels.find((entry) => entry.id === column.id)}
							<td class="channel-cell">
								{#if channel}
									<button
										type="button"
										class="toggle"
										role="switch"
										aria-checked={channel.enabled}
										aria-label={`${category.label} by ${channel.label}`}
										disabled={savingKey === toggleKey(category.id, channel.id)}
										data-testid={`notif-toggle-${category.id}-${channel.id}`}
										onclick={() => void handleToggle(category.id, channel.id)}
									></button>
								{:else}
									<span class="not-offered" aria-hidden="true">—</span>
									<span class="visually-hidden">Not sent by {column.label}</span>
								{/if}
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>

		{#if essentialLabels.length > 0}
			<p class="always-on body" data-testid="notif-always-on">
				We'll always send account, safety and billing notices: {essentialLabels.join(', ')}.
			</p>
		{/if}

		{#if savedMessage}
			<p class="success label" role="status">{savedMessage}</p>
		{/if}
		{#if errorMessage}
			<p class="error label" role="alert">{errorMessage}</p>
		{/if}
	</Card>
</section>

<style>
	.notifications {
		display: grid;
		gap: var(--space-md);
	}
	.hint {
		margin: 0 0 var(--space-md);
		color: var(--color-stone);
	}
	.matrix {
		width: 100%;
		border-collapse: collapse;
	}
	.matrix th,
	.matrix td {
		padding: var(--space-sm) 0;
		border-bottom: 1px solid var(--color-divider);
		vertical-align: middle;
	}
	.matrix thead th {
		padding-top: 0;
		color: var(--color-stone);
		font-family: var(--font-label-family);
		font-size: var(--font-label-size);
		font-weight: var(--font-label-weight);
	}
	.update-column {
		text-align: left;
	}
	.channel-column,
	.channel-cell {
		width: 4rem;
		text-align: center;
	}
	.category-cell {
		display: grid;
		gap: 2px;
		padding-right: var(--space-sm);
		text-align: left;
		font-weight: 400;
	}
	.category-label {
		color: var(--color-ink);
		font-weight: 600;
	}
	.category-description {
		color: var(--color-stone);
		font-size: 0.875rem;
		line-height: 1.4;
	}
	.not-offered {
		color: var(--color-divider);
	}
	.always-on {
		margin: var(--space-md) 0 0;
		color: var(--color-stone);
		font-size: 0.875rem;
	}
	.success {
		margin: var(--space-sm) 0 0;
		color: var(--color-pine);
	}
	.error {
		margin: var(--space-sm) 0 0;
		color: var(--color-peach-deep);
	}
	.toggle {
		position: relative;
		width: 52px;
		height: 44px;
		border-radius: var(--radius-pill);
		cursor: pointer;
		border: none;
		background: transparent;
		padding: 0;
	}
	.toggle:disabled {
		cursor: wait;
		opacity: 0.7;
	}
	.mobile-channel-row {
		display: none;
	}
	@media (max-width: 480px) {
		.matrix thead,
		.channel-cell {
			display: none;
		}
		.update-column {
			width: 100%;
		}
		.mobile-channel-row {
			display: grid;
			gap: var(--space-sm);
			margin-top: var(--space-sm);
		}
		.mobile-channel {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: var(--space-md);
		}
		.mobile-channel-label {
			font-size: 0.875rem;
			font-weight: 600;
		}
	}
	.toggle::before {
		content: '';
		position: absolute;
		top: 9px;
		left: 2px;
		width: 48px;
		height: 26px;
		border-radius: var(--radius-pill);
		background: var(--color-divider);
		transition: background 200ms var(--motion-ease-out-expo);
		pointer-events: none;
	}
	.toggle::after {
		content: '';
		position: absolute;
		top: 12px;
		left: 5px;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		background: var(--color-paper);
		box-shadow: var(--shadow-ambient-rest);
		transition: transform 200ms var(--motion-ease-out-expo);
		pointer-events: none;
	}
	.toggle[aria-checked='true']::before {
		background: var(--color-peach-deep);
	}
	.toggle[aria-checked='true']::after {
		transform: translateX(22px);
	}
	.toggle:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	@media (prefers-reduced-motion: reduce) {
		.toggle::before,
		.toggle::after {
			transition: none;
		}
	}
</style>
