<script lang="ts">
	import type { IconDefinition } from '@fortawesome/free-solid-svg-icons';

	// Inline SVG: the icon fonts would be 280 KB to show twenty glyphs.
	let { icon, class: className = '' }: { icon: IconDefinition; class?: string } = $props();

	const [width, height, , , path] = $derived(icon.icon);
</script>

<svg
	class="inline-block h-[1em] align-[-0.125em] {className}"
	viewBox="0 0 {width} {height}"
	fill="currentColor"
	aria-hidden="true"
>
	<path d={String(path)} />
</svg>
