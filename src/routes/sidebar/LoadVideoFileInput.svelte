<script lang="ts">
	import { videoFile } from '#lib/stores.js';
	import { loadVideo } from '#lib/videoFile.js';
	import Icon from '#lib/Icon.svelte';
	import { faUpload } from '@fortawesome/free-solid-svg-icons/faUpload';

	let input: HTMLInputElement;
	const name = $derived($videoFile?.name ?? 'Load a video');

	export function open() {
		input.click();
	}

	function onChange() {
		loadVideo(input.files);
		input.value = ''; // So that choosing the same file again is a change
	}
</script>

<div class="w-full min-w-0">
	<label
		class="bg-surface-200-700-token btn relative flex cursor-pointer items-center space-x-2 rounded-none py-4 text-left font-mono font-bold has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2"
		title={name}
	>
		<Icon icon={faUpload} />
		<span class="truncate">{name}</span>
		<input
			bind:this={input}
			type="file"
			onchange={onChange}
			accept="video/*,.mkv,.mov,.mxf"
			class="sr-only"
		/>
	</label>
</div>
