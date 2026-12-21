<script lang="ts">
	import VideoComponent from './rightPane/VideoComponent.svelte';
	import VideoFileTopBar from './rightPane/VideoFileTopBar.svelte';
	import MidiTimersContainer from './rightPane/TempoWidgetsContainer.svelte';
	import { appName, appVersion, mediaInfoView, videoFile } from '#lib/stores.js';
	import { fade } from 'svelte/transition';

	/** It opens below the window: bring it into view. */
	function scrollHere(node: HTMLElement) {
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		node.scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
	}

	/** In the page written by the build, read by search engines and link cards, only what never changes. */
	const title = $derived(
		typeof document === 'undefined'
			? `${$appName} - Video Player with MTC Sync`
			: `${$appName} ${$appVersion} - ${$videoFile?.name ?? 'No video loaded'}`
	);
</script>

<svelte:head>
	<title>{title}</title>
</svelte:head>

<section
	class="flex max-h-full min-h-full max-w-full flex-col shadow-neutral-900"
	transition:fade={{ delay: 0, duration: 150 }}
>
	<div id="stage">
		<VideoFileTopBar />
		<VideoComponent />
		<MidiTimersContainer />
	</div>

	{#if $mediaInfoView}
		<!-- As tall as the window from the start: the page can scroll to it before the report is ready -->
		<div
			id="mediaInfoView"
			class={$videoFile ? 'min-h-screen' : ''}
			use:scrollHere
			transition:fade={{ delay: 0, duration: 300 }}
		>
			{#await import('./rightPane/MediaInfoView.svelte') then { default: MediaInfoView }}
				<MediaInfoView />
			{/await}
		</div>
	{/if}
</section>
