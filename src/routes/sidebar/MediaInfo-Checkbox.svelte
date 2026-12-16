<script lang="ts">
	import { tick } from 'svelte';
	import { mediaInfoView } from '#lib/stores.js';

	async function scrollToDiv() {
		await tick(); // The view is added to the page after the change
		document.getElementById('mediaInfoView')?.scrollIntoView({ behavior: 'smooth' });
	}
</script>

<label class="flex cursor-pointer items-center">
	<input
		class="checkbox mr-4"
		type="checkbox"
		bind:checked={$mediaInfoView}
		on:change={() => scrollToDiv()}
	/>
	<span>Video File Detailed Info</span>
</label>
