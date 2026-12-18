<script lang="ts">
	import wordmark from '$lib/assets/peach-fold/wordmark.svg';
	import reversed from '$lib/assets/peach-fold/wordmark-reversed.svg';
	import symbol from '$lib/assets/peach-fold/mark.svg';

	let {
		variant = 'wordmark',
		width = 154,
		alt = ''
	}: {
		variant?: 'wordmark' | 'reversed' | 'symbol';
		width?: number;
		alt?: string;
	} = $props();

	const source = $derived(
		variant === 'symbol' ? symbol : variant === 'reversed' ? reversed : wordmark
	);
	const height = $derived(variant === 'symbol' ? width : Math.round((width * 61) / 346));
</script>

<img src={source} {alt} {width} {height} />

<style>
	img {
		display: block;
		max-width: 100%;
		height: auto;
		flex: none;
	}
</style>
