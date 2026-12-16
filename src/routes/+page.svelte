<script lang="ts">
	import VideoComponent from './rightPane/VideoComponent.svelte';
	import VideoFileTopBar from './rightPane/VideoFileTopBar.svelte';
	import MidiTimersContainer from './rightPane/TempoWidgetsContainer.svelte';
	import { appName, appVersion, mediaInfoView, videoFile } from '#lib/stores.js';
	import { fade } from 'svelte/transition';
</script>

<svelte:head>
	<title>{$appName} {$appVersion} - {$videoFile?.name ?? 'No video loaded'}</title>
</svelte:head>

<section
	class="flex max-h-full min-h-full max-w-full flex-col shadow-neutral-900"
	transition:fade={{ delay: 0, duration: 150 }}
>
	<VideoFileTopBar />
	<VideoComponent />
	<MidiTimersContainer />

	{#if $mediaInfoView}
		<div id="mediaInfoView" transition:fade={{ delay: 0, duration: 300 }}>
			{#await import('./rightPane/MediaInfoView.svelte') then { default: MediaInfoView }}
				<MediaInfoView />
			{/await}
		</div>
	{/if}
</section>
