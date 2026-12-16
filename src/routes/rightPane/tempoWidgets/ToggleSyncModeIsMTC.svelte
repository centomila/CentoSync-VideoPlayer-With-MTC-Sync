<script lang="ts">
	import { syncModeIsMTC } from '#lib/stores.js';
	import { RadioGroup, RadioItem } from '@skeletonlabs/skeleton';
</script>

<div class="w-full space-y-2">
	<p class="title text-bold text-left">Sync Mode</p>
	<RadioGroup display="flex" flexDirection="flex-row" gap="gap-0" padding="p-0">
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
