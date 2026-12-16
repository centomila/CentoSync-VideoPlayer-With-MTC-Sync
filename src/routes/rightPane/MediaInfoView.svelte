<script lang="ts">
	import { analyzeFile } from '#lib/MediaInfo.js';
	import { sidebarIsVisible, videoFile } from '#lib/stores.js';
</script>

{#if $videoFile}
	<div class="mx-auto my-auto max-w-screen-lg px-4 py-8">
		{#await analyzeFile($videoFile)}
			<pre class="text-center">Analyzing {$videoFile.name}</pre>
		{:then report}
			<pre class="text-wrap text-xl">{report}</pre>
		{:catch}
			<p class="text-center">Unable to analyze {$videoFile.name}</p>
		{/await}
	</div>
{:else}
	<div
		class="pointer-events-none fixed right-0 top-0 flex h-screen items-center justify-center text-center transition-all
			{$sidebarIsVisible ? ' left-80' : 'left-0'}"
	>
		<div
			class="title text-surface-50-900-token z-50 mx-auto space-y-8 text-center text-xl dark:text-surface-900-50-token"
		>
			<p>I don't have anything to analyze 🥺</p>
			<hr />
			<p>Please load a video using the button above or drag it into this window.</p>
		</div>
	</div>
{/if}
