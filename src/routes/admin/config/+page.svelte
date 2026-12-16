<script lang="ts">
	import { enhance } from '$app/forms';
	import Button from '$lib/components/Button.svelte';
	import Input from '$lib/components/Input.svelte';
	import {
		CONFIG_SECTION_LABELS,
		LEXICON_ENTRY_TYPE_LABELS,
		configValueToFormString,
		RAND_CONFIG_KEYS,
		type ConfigFieldMeta,
		type ConfigSectionId
	} from '$lib/admin/platform-config-fields';

	let { data, form } = $props();

	let newTagName = $state('');
	let lexiconTerm = $state('');
	let lexiconEntryType = $state('service_term');
	let lexiconServiceTagId = $state('');
	let lexiconLanguageCode = $state('en');
	let lexiconSynonymOf = $state('');
	let saving = $state(false);
	let confirmPricing = $state(false);
	/** What the form shows; compared with the stored value to list unsaved changes (A-05). */
	let drafts = $state<Record<string, string>>({});

	const configByKey = $derived(new Map(data.config.map((row) => [row.key, row])));

	function fieldValue(field: ConfigFieldMeta): string {
		const row = configByKey.get(field.key);
		return configValueToFormString(field.key, row?.value);
	}

	const editableFields = $derived(data.configFields.filter((field) => !field.readOnly));

	// Reset the drafts to the stored values whenever they change, e.g. after a save.
	$effect.pre(() => {
		drafts = Object.fromEntries(editableFields.map((field) => [field.key, fieldValue(field)]));
		confirmPricing = false;
	});

	const pendingChanges = $derived(
		editableFields.flatMap((field) => {
			const draft = drafts[field.key];
			const saved = fieldValue(field);
			return draft !== undefined && draft.trim() !== saved.trim()
				? [{ key: field.key, label: field.label, from: saved, to: draft.trim() }]
				: [];
		})
	);
	const pricingChanged = $derived(
		pendingChanges.some((change) => RAND_CONFIG_KEYS.has(change.key))
	);

	function displayValue(field: ConfigFieldMeta, value: string): string {
		return RAND_CONFIG_KEYS.has(field.key) ? `R${value}` : value || '—';
	}

	function fieldsForSection(section: ConfigSectionId): ConfigFieldMeta[] {
		return data.configFields.filter((field) => field.section === section);
	}

	function sectionKeys(): ConfigSectionId[] {
		return Object.keys(CONFIG_SECTION_LABELS) as ConfigSectionId[];
	}

	function formatLexiconMapsTo(entry: (typeof data.lexicon)[number]): string {
		return JSON.stringify(entry.mapsTo);
	}

	function activeServiceTags() {
		return data.serviceTags.filter((tag) => tag.isActive);
	}
</script>

<main class="admin-panel admin-panel--top admin-config-page" data-testid="admin-platform-config">
	<h1 class="headline">Platform config</h1>
	<p class="body intro">
		Runtime settings, service-tag vocabulary, and search lexicon — effective within five minutes, no
		deploy required.
	</p>

	{#if form?.message}
		<p class="form-message" role="alert">{form.message}</p>
	{/if}
	{#if form?.saved}
		<p class="form-message form-message--success" role="status" data-testid="config-save-success">
			{form.savedCount === 0
				? 'No changes to save.'
				: `Saved ${form.savedCount} setting${form.savedCount === 1 ? '' : 's'}.`}
		</p>
	{/if}
	{#if form?.tagCreated}
		<p class="form-message form-message--success" role="status">Service tag added.</p>
	{/if}
	{#if form?.tagRetired}
		<p class="form-message form-message--success" role="status">Service tag retired.</p>
	{/if}
	{#if form?.lexiconCreated}
		<p class="form-message form-message--success" role="status">Lexicon entry added.</p>
	{/if}

	<form
		class="settings-form"
		method="POST"
		action="?/saveConfig"
		data-testid="config-settings-form"
		use:enhance={() => {
			saving = true;
			return async ({ update }) => {
				await update({ reset: false });
				saving = false;
			};
		}}
	>
		{#each sectionKeys() as section (section)}
			<section class="config-section" aria-labelledby={`section-${section}`}>
				<h2 class="section-title" id={`section-${section}`}>{CONFIG_SECTION_LABELS[section]}</h2>
				<div class="config-grid">
					{#each fieldsForSection(section) as field (field.key)}
						{@const error = form?.fieldErrors?.[field.key] ?? ''}
						<div class="config-card" data-testid={`config-field-${field.key}`}>
							{#if field.readOnly}
								<div class="config-card__header">
									<p class="config-card__label">{field.label}</p>
									<span class="status-chip">Read-only</span>
								</div>
								<p class="config-card__value">{displayValue(field, fieldValue(field))}</p>
							{:else if field.inputType === 'textarea'}
								<label class="config-card__label" for={`value-${field.key}`}>{field.label}</label>
								<textarea
									id={`value-${field.key}`}
									class="textarea"
									name={`value:${field.key}`}
									rows="5"
									aria-invalid={error ? 'true' : undefined}
									bind:value={() => drafts[field.key] ?? '', (next) => (drafts[field.key] = next)}
								></textarea>
								{#if error}<p class="field-error" role="alert">{error}</p>{/if}
							{:else if field.inputType === 'rands'}
								<label class="config-card__label" for={`value-${field.key}`}>{field.label}</label>
								<div class="currency-input" class:currency-input--error={Boolean(error)}>
									<span class="currency-input__prefix" aria-hidden="true">R</span>
									<input
										id={`value-${field.key}`}
										name={`value:${field.key}`}
										inputmode="decimal"
										autocomplete="off"
										aria-invalid={error ? 'true' : undefined}
										aria-describedby={`help-${field.key}`}
										bind:value={() => drafts[field.key] ?? '', (next) => (drafts[field.key] = next)}
									/>
								</div>
								{#if error}<p class="field-error" role="alert">{error}</p>{/if}
							{:else}
								<Input
									id={`value-${field.key}`}
									name={`value:${field.key}`}
									label={field.label}
									type="text"
									bind:value={() => drafts[field.key] ?? '', (next) => (drafts[field.key] = next)}
									{error}
								/>
							{/if}
							{#if field.help}
								<p class="config-card__help" id={`help-${field.key}`}>{field.help}</p>
							{/if}
							<p class="config-card__key">{field.key}</p>
						</div>
					{/each}
				</div>
			</section>
		{/each}

		<div class="save-bar" data-testid="config-save-bar">
			{#if pendingChanges.length > 0}
				<details class="pending-changes">
					<summary>
						{pendingChanges.length} unsaved change{pendingChanges.length === 1 ? '' : 's'}
					</summary>
					<ul>
						{#each pendingChanges as change (change.key)}
							<li>
								<strong>{change.label}:</strong>
								{change.from || '—'} → {change.to || '—'}
							</li>
						{/each}
					</ul>
				</details>
			{:else}
				<p class="pending-changes">All settings saved.</p>
			{/if}
			{#if pricingChanged || form?.needsPricingConfirmation}
				<label class="confirm-pricing">
					<input type="checkbox" name="confirmPricing" bind:checked={confirmPricing} />
					I've checked the new prices. Providers are billed these amounts.
				</label>
			{/if}
			<Button
				type="submit"
				variant="primary"
				disabled={saving || pendingChanges.length === 0 || (pricingChanged && !confirmPricing)}
			>
				{saving ? 'Saving…' : 'Save changes'}
			</Button>
		</div>
	</form>

	<section class="config-section" aria-labelledby="section-service-tags">
		<h2 class="section-title" id="section-service-tags">Service tag vocabulary</h2>
		<p class="body section-intro">
			Curated tags providers can select. Retiring a tag hides it from new selections without
			breaking existing profiles.
		</p>

		<form
			class="inline-form"
			method="POST"
			action="?/createServiceTag"
			data-testid="service-tag-create"
			use:enhance={() => {
				return async ({ result, update }) => {
					await update();
					if (result.type === 'success' && result.data?.tagCreated) {
						newTagName = '';
					}
				};
			}}
		>
			<Input
				id="new-service-tag"
				name="name"
				label="New service tag"
				placeholder="e.g. Prenatal massage"
				bind:value={newTagName}
			/>
			<div class="inline-form__actions">
				<Button type="submit" variant="secondary">Add tag</Button>
			</div>
		</form>

		<ul class="tag-list" data-testid="service-tag-list">
			{#each data.serviceTags as tag (tag.id)}
				<li class="tag-row" data-testid="service-tag-item" data-tag-id={tag.id}>
					<div>
						<span class="tag-row__name">{tag.name}</span>
						<span class="tag-row__slug"> · {tag.slug}</span>
					</div>
					{#if tag.isActive}
						<form
							method="POST"
							action="?/retireServiceTag"
							use:enhance
							data-testid="service-tag-retire"
						>
							<input type="hidden" name="tagId" value={tag.id} />
							<Button type="submit" variant="ghost" ariaLabel={`Retire ${tag.name}`}>Retire</Button>
						</form>
					{:else}
						<span class="status-chip">Retired</span>
					{/if}
				</li>
			{/each}
		</ul>
	</section>

	<section class="config-section" aria-labelledby="section-lexicon">
		<h2 class="section-title" id="section-lexicon">Search lexicon</h2>
		<p class="body section-intro">
			Natural-language phrases mapped to structured search intents. Changes apply without a deploy.
		</p>

		<form
			class="lexicon-form"
			method="POST"
			action="?/createLexicon"
			data-testid="lexicon-create"
			use:enhance={() => {
				return async ({ result, update }) => {
					await update();
					if (result.type === 'success' && result.data?.lexiconCreated) {
						lexiconTerm = '';
						lexiconSynonymOf = '';
					}
				};
			}}
		>
			<Input
				id="lexicon-term"
				name="term"
				label="Surface term"
				placeholder="e.g. deep tissue"
				bind:value={lexiconTerm}
			/>
			<div class="field">
				<label class="label" for="lexicon-entry-type">Entry type</label>
				<select
					id="lexicon-entry-type"
					class="select"
					name="entryType"
					bind:value={lexiconEntryType}
				>
					{#each data.lexiconEntryTypes as entryType (entryType)}
						<option value={entryType}>{LEXICON_ENTRY_TYPE_LABELS[entryType] ?? entryType}</option>
					{/each}
				</select>
			</div>

			{#if lexiconEntryType === 'service_term'}
				<div class="field">
					<label class="label" for="lexicon-service-tag">Maps to service tag</label>
					<select
						id="lexicon-service-tag"
						class="select"
						name="serviceTagId"
						bind:value={lexiconServiceTagId}
					>
						<option value="">Choose a tag</option>
						{#each activeServiceTags() as tag (tag.id)}
							<option value={tag.id}>{tag.name}</option>
						{/each}
					</select>
				</div>
			{:else if lexiconEntryType === 'language'}
				<Input
					id="lexicon-language"
					name="languageCode"
					label="Language code"
					placeholder="en"
					bind:value={lexiconLanguageCode}
				/>
			{:else if lexiconEntryType === 'synonym'}
				<Input
					id="lexicon-synonym-of"
					name="synonymOf"
					label="Canonical term"
					placeholder="deep tissue"
					bind:value={lexiconSynonymOf}
				/>
			{/if}

			<div class="inline-form__actions">
				<Button type="submit" variant="secondary">Add lexicon entry</Button>
			</div>
		</form>

		<ul class="lexicon-list" data-testid="lexicon-list">
			{#each data.lexicon.filter((entry) => entry.isActive) as entry (entry.id)}
				<li class="lexicon-row" data-testid="lexicon-item" data-entry-id={entry.id}>
					<div>
						<span class="lexicon-row__term">{entry.term}</span>
						<span class="lexicon-row__meta">
							· {LEXICON_ENTRY_TYPE_LABELS[entry.entryType] ?? entry.entryType} ·
							{formatLexiconMapsTo(entry)}
						</span>
					</div>
				</li>
			{/each}
		</ul>
	</section>
</main>

<style>
	.config-card,
	.field,
	.select,
	.textarea {
		min-width: 0;
	}
	.select,
	.textarea {
		max-width: 100%;
	}
	.config-card__header,
	.inline-form__actions,
	.tag-row,
	.lexicon-row {
		flex-wrap: wrap;
	}
	.config-section {
		overflow-wrap: anywhere;
	}
	.admin-config-page {
		max-width: 100%;
		overflow-x: clip;
	}

	.admin-panel {
		padding: 0 var(--space-lg) var(--space-xl);
	}

	.admin-panel--top {
		padding-top: var(--space-lg);
	}

	.headline {
		font-family: var(--font-display-family);
		font-size: var(--font-headline-size);
	}

	.body {
		margin-top: var(--space-sm);
		color: var(--color-stone);
	}

	.intro,
	.section-intro {
		max-width: 42rem;
	}

	.form-message {
		margin-top: var(--space-md);
		padding: var(--space-sm) var(--space-md);
		border-radius: var(--radius-md);
		background: var(--color-blush);
		color: var(--color-ink);
	}

	.form-message--success {
		background: color-mix(in srgb, var(--color-pine) 12%, var(--color-paper));
	}

	.config-section {
		margin-top: var(--space-xl);
	}

	.section-title {
		font-family: var(--font-title-family);
		font-size: var(--font-title-size);
		font-weight: var(--font-title-weight);
	}

	.section-intro {
		margin-top: var(--space-xs);
	}

	.config-grid {
		margin-top: var(--space-md);
		display: grid;
		gap: var(--space-md);
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
	}

	.config-card {
		background: var(--color-paper);
		border-radius: var(--radius-md);
		padding: var(--space-md);
		box-shadow: var(--shadow-ambient-rest);
		display: flex;
		flex-direction: column;
		gap: var(--space-sm);
	}

	.settings-form {
		display: grid;
		gap: var(--space-lg);
	}
	/* One save for every setting, always within reach (A-05). */
	.save-bar {
		position: sticky;
		bottom: 0;
		z-index: 5;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-sm) var(--space-md);
		padding: var(--space-md);
		border-top: 1px solid var(--color-divider);
		background: var(--color-cream);
	}
	.pending-changes {
		margin: 0 auto 0 0;
		color: var(--color-stone);
	}
	.pending-changes summary {
		cursor: pointer;
		color: var(--color-ink);
		font-weight: 600;
	}
	.pending-changes ul {
		margin: var(--space-xs) 0 0;
		padding-left: var(--space-md);
	}
	.confirm-pricing {
		display: flex;
		align-items: center;
		gap: var(--space-sm);
		min-height: 44px;
		color: var(--color-ink);
	}
	.confirm-pricing input {
		width: 20px;
		height: 20px;
		accent-color: var(--color-peach-deep);
	}
	.currency-input {
		display: flex;
		align-items: center;
		min-height: 48px;
		border: 1px solid var(--color-stone);
		border-radius: var(--radius-md);
		background: var(--color-paper);
	}
	.currency-input:focus-within {
		border-color: var(--color-peach-deep);
		box-shadow: 0 0 0 3px var(--color-focus-ring);
	}
	.currency-input--error {
		border-color: var(--color-error);
	}
	.currency-input__prefix {
		padding: 0 var(--space-xs) 0 var(--space-md);
		color: var(--color-stone);
		font-weight: 600;
	}
	.currency-input input {
		flex: 1;
		min-width: 0;
		min-height: 46px;
		padding: 0 var(--space-md) 0 0;
		border: none;
		background: transparent;
		color: var(--color-ink);
		font: inherit;
		outline: none;
	}
	.config-card__value {
		margin: 0;
		color: var(--color-ink);
		font-weight: 600;
	}
	.field-error {
		margin: 0;
		color: var(--color-error);
		font-size: var(--font-label-size);
	}
	.config-card__header {
		display: flex;
		justify-content: space-between;
		gap: var(--space-sm);
		align-items: flex-start;
	}

	.config-card__label {
		margin: 0;
		font-size: 1rem;
		font-weight: 700;
	}

	.config-card__key {
		margin: 0;
		font-size: 0.75rem;
		color: var(--color-stone);
		font-family: monospace;
	}

	.config-card__help {
		margin: 0;
		font-size: 0.875rem;
		color: var(--color-stone);
	}

	.inline-form__actions {
		margin-top: var(--space-xs);
		display: flex;
		gap: var(--space-sm);
	}

	.status-chip {
		flex-shrink: 0;
		border-radius: 999px;
		padding: 6px 12px;
		font-size: 0.75rem;
		font-weight: 700;
		background: var(--color-divider);
		color: var(--color-ink);
		white-space: nowrap;
	}

	.inline-form,
	.lexicon-form {
		margin-top: var(--space-md);
		display: flex;
		flex-direction: column;
		gap: var(--space-sm);
		max-width: 28rem;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: var(--space-xs);
	}

	.label {
		font-family: var(--font-label-family);
		font-size: var(--font-label-size);
		font-weight: var(--font-label-weight);
		letter-spacing: var(--font-label-letter-spacing);
		color: var(--color-ink);
	}

	.select {
		background: var(--color-paper);
		border: 1px solid var(--color-stone);
		border-radius: var(--radius-md);
		padding: 16px var(--space-md);
		font-family: var(--font-body-family);
		font-size: var(--font-body-size);
		color: var(--color-ink);
		min-height: 48px;
	}

	.select:focus {
		border: 2px solid var(--color-peach-deep);
		outline: none;
		box-shadow: 0 0 0 3px var(--color-focus-ring);
	}

	.textarea {
		background: var(--color-paper);
		border: 1px solid var(--color-stone);
		border-radius: var(--radius-md);
		padding: var(--space-md);
		font-family: var(--font-body-family);
		font-size: var(--font-body-size);
		color: var(--color-ink);
		min-height: 8rem;
		resize: vertical;
	}

	.textarea:focus {
		border: 2px solid var(--color-peach-deep);
		outline: none;
		box-shadow: 0 0 0 3px var(--color-focus-ring);
	}

	.tag-list,
	.lexicon-list {
		margin-top: var(--space-md);
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--space-sm);
	}

	.tag-row,
	.lexicon-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--space-md);
		padding: var(--space-md);
		border-radius: var(--radius-md);
		background: var(--color-paper);
		box-shadow: var(--shadow-ambient-rest);
		min-height: 44px;
	}

	.tag-row__name,
	.lexicon-row__term {
		font-weight: 600;
	}

	.tag-row__slug,
	.lexicon-row__meta {
		color: var(--color-stone);
		font-size: 0.875rem;
	}

	@media (prefers-reduced-motion: reduce) {
		.config-card,
		.tag-row,
		.lexicon-row {
			transition: none;
		}
	}
</style>
