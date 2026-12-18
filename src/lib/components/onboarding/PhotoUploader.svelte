<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	type GalleryPhoto = {
		id: string;
		photoId: string;
		isPrimary: boolean;
		cardUrl: string;
	};

	let {
		photos = [],
		maxPhotos = 12,
		onUploaded
	}: {
		photos?: GalleryPhoto[];
		maxPhotos?: number;
		onUploaded?: () => void | Promise<void>;
	} = $props();

	let uploading = $state(false);
	let busy = $state(false);
	let feedback = $state('');
	let errorMessage = $state<string | null>(null);
	let fileInput: HTMLInputElement | undefined = $state();
	/** The photo whose actions are open (P-02); one at a time, like an action sheet. */
	let selectedPhotoId = $state<string | null>(null);
	let confirmingRemove = $state(false);
	/** Set while the file picker is choosing a replacement for this photo. */
	let replacingPhotoId: string | null = null;
	let draggedPhotoId = $state<string | null>(null);

	const selected = $derived(photos.find((photo) => photo.photoId === selectedPhotoId) ?? null);
	const selectedIndex = $derived(
		selected ? photos.findIndex((photo) => photo.photoId === selected.photoId) : -1
	);

	function resetMessages() {
		errorMessage = null;
		feedback = '';
	}

	/** Uploads and attaches a file; resolves to the attached photo id, or null on failure. */
	async function uploadFile(file: File): Promise<string | null> {
		const form = new FormData();
		form.append('file', file);
		form.append('scope', 'profile_photo');

		const uploadRes = await fetch('/api/media/uploads', { method: 'POST', body: form });
		const uploadBody = await uploadRes.json();
		if (!uploadRes.ok) {
			errorMessage =
				uploadBody?.error?.fields?.[0]?.message ??
				uploadBody?.error?.message ??
				'Could not upload this photo.';
			return null;
		}

		const photoId = uploadBody.data.photoId as string;
		const attachRes = await fetch('/api/provider/profile/photos', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ photoId })
		});
		if (!attachRes.ok) {
			const attachBody = await attachRes.json();
			errorMessage = attachBody?.error?.message ?? 'Could not add photo to your gallery.';
			return null;
		}
		return photoId;
	}

	async function addPhoto(file: File) {
		const photoId = await uploadFile(file);
		if (!photoId) return;
		// Uploads are deduplicated by content, so the same file resolves to an existing photo.
		const duplicate = photos.some((photo) => photo.photoId === photoId);
		await refreshGallery();
		feedback = duplicate
			? 'This photo is already in your gallery.'
			: 'Photo added to your gallery.';
	}

	async function replacePhoto(previous: GalleryPhoto, file: File) {
		const photoId = await uploadFile(file);
		if (!photoId) return;
		if (photoId === previous.photoId) {
			feedback = 'That is the same photo — nothing changed.';
			return;
		}
		if (previous.isPrimary && !(await request(`/${photoId}/primary`, 'PUT'))) return;
		if (!(await request(`/${previous.photoId}`, 'DELETE'))) return;
		await refreshGallery();
		selectedPhotoId = null;
		feedback = 'Photo replaced.';
	}

	async function onPickFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		const replacing = photos.find((photo) => photo.photoId === replacingPhotoId) ?? null;
		replacingPhotoId = null;
		if (!file || uploading) return;
		resetMessages();
		uploading = true;
		try {
			if (replacing) await replacePhoto(replacing, file);
			else await addPhoto(file);
		} catch {
			errorMessage = 'Could not upload this photo. Check your connection and try again.';
		} finally {
			uploading = false;
		}
	}

	function openPicker(replacing: GalleryPhoto | null = null) {
		replacingPhotoId = replacing?.photoId ?? null;
		fileInput?.click();
	}

	async function refreshGallery() {
		if (onUploaded) await onUploaded();
		else await invalidateAll();
	}

	async function request(path: string, method: 'PUT' | 'DELETE', body?: unknown): Promise<boolean> {
		const response = await fetch(`/api/provider/profile/photos${path}`, {
			method,
			...(body === undefined
				? {}
				: { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
		});
		if (!response.ok) errorMessage = 'Could not update this photo. Try again.';
		return response.ok;
	}

	async function runAction(action: () => Promise<boolean>, success: string) {
		if (busy) return;
		resetMessages();
		busy = true;
		try {
			if (await action()) {
				await refreshGallery();
				feedback = success;
			}
		} catch {
			errorMessage = 'Could not update this photo. Check your connection and try again.';
		} finally {
			busy = false;
		}
	}

	function makePrimary(photo: GalleryPhoto) {
		void runAction(() => request(`/${photo.photoId}/primary`, 'PUT'), 'Primary photo updated.');
	}

	function removePhoto(photo: GalleryPhoto) {
		confirmingRemove = false;
		selectedPhotoId = null;
		void runAction(() => request(`/${photo.photoId}`, 'DELETE'), 'Photo removed.');
	}

	function moveTo(photoId: string, targetIndex: number) {
		const from = photos.findIndex((photo) => photo.photoId === photoId);
		if (from < 0 || targetIndex < 0 || targetIndex >= photos.length || from === targetIndex) return;
		const order = photos.map((photo) => photo.photoId);
		const [moved] = order.splice(from, 1);
		order.splice(targetIndex, 0, moved!);
		void runAction(() => request('/order', 'PUT', { order }), 'Photo order saved.');
	}

	function toggleSelected(photo: GalleryPhoto) {
		confirmingRemove = false;
		selectedPhotoId = selectedPhotoId === photo.photoId ? null : photo.photoId;
	}

	function onDrop(target: GalleryPhoto) {
		if (draggedPhotoId && draggedPhotoId !== target.photoId) {
			moveTo(
				draggedPhotoId,
				photos.findIndex((photo) => photo.photoId === target.photoId)
			);
		}
		draggedPhotoId = null;
	}
</script>

<div class="gallery">
	<div class="upload-grid">
		{#each photos as photo, index (photo.id)}
			<button
				type="button"
				class="upload-thumb"
				class:upload-thumb--selected={selectedPhotoId === photo.photoId}
				class:upload-thumb--dragging={draggedPhotoId === photo.photoId}
				data-testid="gallery-thumb"
				aria-expanded={selectedPhotoId === photo.photoId}
				aria-controls="photo-actions"
				aria-label={`Photo ${index + 1} of ${photos.length}${photo.isPrimary ? ', primary' : ''}. Show actions`}
				draggable="true"
				ondragstart={() => (draggedPhotoId = photo.photoId)}
				ondragend={() => (draggedPhotoId = null)}
				ondragover={(event) => event.preventDefault()}
				ondrop={(event) => {
					event.preventDefault();
					onDrop(photo);
				}}
				onclick={() => toggleSelected(photo)}
			>
				<img src={photo.cardUrl} alt="" class="thumb-img" draggable="false" />
				{#if photo.isPrimary}
					<span class="primary-tag label" aria-hidden="true">Primary</span>
				{/if}
			</button>
		{/each}
		{#if photos.length < maxPhotos}
			<button
				type="button"
				class="upload-dropzone"
				disabled={uploading}
				onclick={() => openPicker()}
				aria-busy={uploading}
			>
				<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<path
						d="M12 5v14M5 12h14"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
					/>
				</svg>
				{uploading ? 'Uploading…' : 'Add photo'}
			</button>
		{/if}
		<input
			bind:this={fileInput}
			type="file"
			accept="image/jpeg,image/png,image/webp,image/heic,.heic"
			class="sr-only"
			aria-label="Upload profile photo"
			onchange={onPickFile}
		/>
	</div>

	{#if selected}
		<div class="photo-actions" id="photo-actions" role="group" aria-label="Photo actions">
			{#if confirmingRemove}
				<p class="confirm-copy">Remove this photo from your profile?</p>
				<button
					type="button"
					class="action action--danger"
					disabled={busy}
					onclick={() => removePhoto(selected)}
				>
					Remove photo
				</button>
				<button type="button" class="action" onclick={() => (confirmingRemove = false)}>
					Keep it
				</button>
			{:else}
				{#if !selected.isPrimary}
					<button
						type="button"
						class="action"
						disabled={busy}
						onclick={() => makePrimary(selected)}
					>
						Make primary
					</button>
				{/if}
				<button
					type="button"
					class="action"
					disabled={busy || uploading}
					onclick={() => openPicker(selected)}
				>
					Replace
				</button>
				{#if photos.length > 1}
					<button
						type="button"
						class="action"
						disabled={busy || selectedIndex === 0}
						onclick={() => moveTo(selected.photoId, selectedIndex - 1)}
					>
						Move earlier
					</button>
					<button
						type="button"
						class="action"
						disabled={busy || selectedIndex === photos.length - 1}
						onclick={() => moveTo(selected.photoId, selectedIndex + 1)}
					>
						Move later
					</button>
				{/if}
				<button
					type="button"
					class="action action--danger"
					disabled={busy}
					onclick={() => (confirmingRemove = true)}
				>
					Remove
				</button>
			{/if}
		</div>
	{/if}

	<p class="upload-feedback" role="status">{feedback}</p>
	{#if errorMessage}
		<p class="form-error" role="alert">{errorMessage}</p>
	{/if}
	{#if photos.length > 1}
		<p class="hint body">
			Tap a photo to make it primary, replace or remove it. On a computer you can also drag photos
			to reorder them.
		</p>
	{/if}
</div>

<style>
	.upload-feedback {
		margin: 0;
	}
	.upload-feedback:not(:empty) {
		margin-top: var(--space-sm);
	}
	.upload-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
		gap: var(--space-sm);
	}
	.upload-dropzone {
		aspect-ratio: 1 / 1;
		border: 1.5px dashed var(--color-divider);
		border-radius: var(--radius-md);
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 4px;
		color: var(--color-stone);
		background: none;
		font-family: var(--font-body-family);
		font-size: 0.75rem;
		font-weight: 600;
		cursor: pointer;
		min-height: 44px;
		width: 100%;
	}
	.upload-dropzone:hover:not(:disabled) {
		border-color: var(--color-peach-deep);
		color: var(--color-peach-deep);
	}
	.upload-dropzone:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.upload-dropzone:disabled {
		opacity: 0.7;
		cursor: wait;
	}
	.upload-thumb {
		position: relative;
		aspect-ratio: 1 / 1;
		padding: 0;
		border: 2px solid transparent;
		border-radius: var(--radius-md);
		background: linear-gradient(155deg, var(--color-blush) 0%, var(--color-peach) 100%);
		overflow: hidden;
		cursor: pointer;
	}
	.upload-thumb--selected {
		border-color: var(--color-ink);
	}
	.upload-thumb--dragging {
		opacity: 0.5;
	}
	.upload-thumb:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.thumb-img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.primary-tag {
		position: absolute;
		bottom: 6px;
		left: 6px;
		padding: 2px 8px;
		border-radius: var(--radius-pill);
		background: var(--color-ink);
		color: var(--color-paper);
		font-size: 0.6875rem;
	}
	.photo-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-sm);
		margin-top: var(--space-sm);
		padding: var(--space-sm);
		border-radius: var(--radius-md);
		background: var(--color-paper);
		box-shadow: var(--shadow-ambient-rest);
	}
	.confirm-copy {
		flex-basis: 100%;
		margin: 0;
		color: var(--color-ink);
	}
	.action {
		min-height: 44px;
		padding: 0 var(--space-md);
		border: 1px solid var(--color-divider);
		border-radius: var(--radius-pill);
		background: var(--color-paper);
		color: var(--color-ink);
		font-family: var(--font-label-family);
		font-size: 0.875rem;
		font-weight: 600;
		cursor: pointer;
	}
	.action:disabled {
		color: var(--color-stone);
		cursor: not-allowed;
	}
	.action--danger {
		border-color: var(--color-error);
		color: var(--color-error);
	}
	.action:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.form-error {
		color: var(--color-error);
		margin: var(--space-sm) 0 0;
	}
	.hint {
		margin: var(--space-sm) 0 0;
		color: var(--color-stone);
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
</style>
