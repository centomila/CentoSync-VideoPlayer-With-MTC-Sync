<script lang="ts">
	import { mediaInfoView } from '#lib/stores.js';
</script>

<label class="flex cursor-pointer items-center">
	<input class="checkbox mr-4" type="checkbox" bind:checked={$mediaInfoView} />
	<span>Video File Detailed Info</span>
</label>
