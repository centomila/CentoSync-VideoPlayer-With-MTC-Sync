<script lang="ts">
	import { bpmComponent, selectedMidiInputSPP } from '#lib/stores.js';

	$: disabled = $selectedMidiInputSPP === 'DISABLED';
	$: if (disabled) $bpmComponent = false;
</script>

<!-- Frontend -->
<label class="flex items-center {disabled ? 'cursor-not-allowed text-gray-500' : 'cursor-pointer'}">
	<input class="checkbox mr-4" type="checkbox" bind:checked={$bpmComponent} {disabled} />
	<p>Clock (BPM)</p>
</label>
