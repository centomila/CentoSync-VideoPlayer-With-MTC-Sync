<script lang="ts">
	import { selectedMidiInputSPP, midiInputs } from '#lib/stores.js';

	/** The manual shows a second copy: its ids must differ from those of the sidebar. */
	export let idPrefix = '';
</script>

<div class="space-y-2">
	<div class="flex w-full justify-between">
		<label class="title text-bold text-left" for="{idPrefix}midi-inputs-spp">SPP/Clock</label>
		<span
			class="flex items-center gap-1 align-text-bottom font-mono text-xs font-light text-primary-500"
			title="MIDI Clock and Song Position Pointer Port"
		>
			MIDI Port 2
		</span>
	</div>
	<select
		class="select w-full text-left"
		id="{idPrefix}midi-inputs-spp"
		bind:value={$selectedMidiInputSPP}
	>
		{#each $midiInputs as input (input.value)}
			<option value={input.value}>{input.name}</option>
		{/each}
	</select>
</div>
