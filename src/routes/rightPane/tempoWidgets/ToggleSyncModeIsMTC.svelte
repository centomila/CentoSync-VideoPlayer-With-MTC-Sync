<script lang="ts">
	import { syncModeIsMTC } from '#lib/stores.js';
	import { RadioGroup, RadioItem } from '@skeletonlabs/skeleton';

	/** The manual shows a second copy: its ids must differ from those of the sidebar. */
	export let idPrefix = '';
</script>

<div class="w-full space-y-2">
	<p class="title text-bold text-left" id="{idPrefix}sync-mode-label">Sync Mode</p>
	<RadioGroup
		display="flex"
		flexDirection="flex-row"
		gap="gap-0"
		padding="p-0"
		labelledby="{idPrefix}sync-mode-label"
	>
		<RadioItem
			bind:group={$syncModeIsMTC}
			name="justify"
			value={true}
			class="min-w-16 py-1"
			title="MIDI TimeCode (MTC)"
		>
			MTC
		</RadioItem>
		<RadioItem
			bind:group={$syncModeIsMTC}
			name="justify"
			value={false}
			class="min-w-16 py-1"
			title="Song Position Pointer (SPP)"
		>
			SPP
		</RadioItem>
	</RadioGroup>
</div>
