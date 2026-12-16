<script lang="ts">
	import { mtcData, mtcFrameRate, syncModeIsMTC } from '#lib/stores.js';
	import { FORMATS } from '#lib/sync/frameRate.js';

	const titleHover =
		'Auto measures the real frame rate of the timecode, in about 5 seconds of playback. Choose it by hand if your DAW is not recognized, or to have the right position from the first moment.';
</script>

{#if $syncModeIsMTC}
	<div class="space-y-2" title={titleHover}>
		<label class="title text-bold block text-left" for="mtc-frame-rate">MTC Frame Rate</label>
		<select class="select w-full text-left" id="mtc-frame-rate" bind:value={$mtcFrameRate}>
			<option value="auto">
				Auto{$mtcFrameRate === 'auto' && $mtcData.format ? ` (${$mtcData.format})` : ''}
			</option>
			{#each FORMATS as { name } (name)}
				<option value={name}>
					{name.replace('DF', 'drop frame').replace('Bitwig', '(Bitwig 29 FPS)')}
				</option>
			{/each}
		</select>
	</div>
{/if}
