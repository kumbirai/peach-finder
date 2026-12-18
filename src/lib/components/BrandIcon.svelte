<script module lang="ts">
	export type BrandIconName =
		| 'search'
		| 'near-me'
		| 'location'
		| 'filters'
		| 'available'
		| 'massage'
		| 'duration'
		| 'price'
		| 'reviews'
		| 'language'
		| 'account'
		| 'practice'
		| 'message'
		| 'call'
		| 'verified'
		| 'report'
		| 'back'
		| 'close'
		| 'menu'
		| 'chevron-down';
</script>

<script lang="ts">
	import sprite from '$lib/assets/peach-fold/icons.svg?no-inline';

	let {
		name,
		size = 24,
		class: className
	}: { name: BrandIconName; size?: number; class?: string } = $props();
</script>

<svg
	class={className}
	width={size}
	height={size}
	viewBox="0 0 24 24"
	aria-hidden="true"
	focusable="false"
>
	<use href={`${sprite}#${name}`}></use>
</svg>

<style>
	svg {
		display: block;
		flex: none;
	}
</style>
