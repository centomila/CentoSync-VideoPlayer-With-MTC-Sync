<script lang="ts">
	import { get, type Writable } from 'svelte/store';
	import * as stores from '#lib/stores.js';
	import { findFormat } from '#lib/sync/frameRate.js';
	import Icon from '#lib/Icon.svelte';
	import { faSliders } from '@fortawesome/free-solid-svg-icons/faSliders';

	const booleans: Record<string, Writable<boolean>> = {
		syncModeIsMTC: stores.syncModeIsMTC,
		alternativeMTCStartStop: stores.alternativeMTCStartStop,
		videoAlwaysSync: stores.videoAlwaysSync,
		trackPositionComponent: stores.trackPositionComponent,
		midiTimecodeComponent: stores.midiTimecodeComponent,
		elapsedFramesComponent: stores.elapsedFramesComponent,
		bpmComponent: stores.bpmComponent
	};
	const numbers: Record<string, Writable<number | null>> = {
		videoOffsetMinutes: stores.videoOffsetMinutes,
		videoOffsetSeconds: stores.videoOffsetSeconds
	};
	const strings: Record<string, Writable<string>> = {
		theme: stores.theme,
		mtcFrameRate: stores.mtcFrameRate,
		selectedMidiInputSPP: stores.selectedMidiInputSPP,
		selectedMidiInputMTC: stores.selectedMidiInputMTC
	};

	/** What a saved text can be. Anything else, old or damaged, is left out. */
	const accepted: Record<string, (value: string) => boolean> = {
		theme: (value) => stores.themes.includes(value),
		mtcFrameRate: (value) => value === 'auto' || findFormat(value) !== null
	};

	function save() {
		for (const [key, store] of Object.entries({ ...booleans, ...numbers, ...strings })) {
			localStorage.setItem(key, String(get(store as Writable<unknown>) ?? 0));
		}
	}

	function load() {
		// Ports first: the BPM widget is switched off while the clock port is disabled.
		for (const [key, store] of Object.entries(strings)) {
			const value = localStorage.getItem(key);
			if (value && (accepted[key]?.(value) ?? true)) store.set(value);
		}
		for (const [key, store] of Object.entries(numbers)) {
			const value = parseFloat(localStorage.getItem(key) ?? '');
			if (Number.isFinite(value)) store.set(value);
		}
		for (const [key, store] of Object.entries(booleans)) {
			const value = localStorage.getItem(key);
			if (value === 'true' || value === 'false') store.set(value === 'true');
		}
	}
</script>

<div class="flex w-full items-center">
	<Icon icon={faSliders} class="text-token mr-4" />
	<div class="flex w-full items-center justify-between space-x-2">
		<button
			class="variant-filled-primary btn max-h-8 w-1/2 font-bold hover:variant-filled-secondary"
			onclick={save}
			title="Save configuration"
		>
			<span class="text-xs">Save</span>
		</button>
		<button
			class="variant-filled-primary btn max-h-8 w-1/2 font-bold hover:variant-filled-secondary"
			onclick={load}
			title="Load configuration"
		>
			<span class="text-xs">Load</span>
		</button>
	</div>
</div>
