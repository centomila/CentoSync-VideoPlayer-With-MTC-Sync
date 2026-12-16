<script lang="ts">
	import BpmDiv from './tempoWidgets/BpmDiv.svelte';
	import TrackPositionDiv from './tempoWidgets/TrackPositionDiv.svelte';
	import MidiTimeCodeDiv from './tempoWidgets/MidiTimeCodeDiv.svelte';
	import ElapsedFramesDiv from './tempoWidgets/ElapsedFramesDiv.svelte';
	import {
		bpmComponent,
		selectedMidiInputSPP,
		midiTimecodeComponent,
		elapsedFramesComponent,
		trackPositionComponent,
		syncModeIsMTC
	} from '#lib/stores.js';

	import { fade } from 'svelte/transition';

	const cell =
		'border-surface-300-600-token flex-auto max-w-md border-r first:border-l-0 last:border-r-0 py-2 lg:px-4';

	$: bpmVisible = $bpmComponent && $selectedMidiInputSPP !== 'DISABLED';
	$: visible =
		$trackPositionComponent ||
		bpmVisible ||
		($syncModeIsMTC && ($midiTimecodeComponent || $elapsedFramesComponent));
</script>

<div class="border-surface-300-600-token flex justify-center {visible ? 'border-t' : ''}">
	{#if $midiTimecodeComponent && $syncModeIsMTC}
		<div class={cell} transition:fade={{ delay: 0, duration: 150 }}>
			<MidiTimeCodeDiv />
		</div>
	{/if}
	{#if $elapsedFramesComponent && $syncModeIsMTC}
		<div class={cell} transition:fade={{ delay: 0, duration: 150 }}>
			<ElapsedFramesDiv />
		</div>
	{/if}
	{#if $trackPositionComponent}
		<div class={cell} transition:fade={{ delay: 0, duration: 150 }}>
			<TrackPositionDiv />
		</div>
	{/if}
	{#if bpmVisible}
		<div class={cell} transition:fade={{ delay: 0, duration: 150 }}>
			<BpmDiv />
		</div>
	{/if}
</div>
