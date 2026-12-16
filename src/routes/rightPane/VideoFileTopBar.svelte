<script lang="ts">
	import { mediaInfoView, sidebarIsVisible } from '#lib/stores.js';
	import { isShortcut, loadVideo } from '#lib/videoFile.js';
	import Icon from '#lib/Icon.svelte';
	import { faCircleInfo } from '@fortawesome/free-solid-svg-icons/faCircleInfo';
	import { faInfo } from '@fortawesome/free-solid-svg-icons/faInfo';
	import SelectVideoFile from '../sidebar/LoadVideoFileInput.svelte';
	import SidebarToggle from '../sidebar/SidebarToggle.svelte';

	let picker: ReturnType<typeof SelectVideoFile>;
	/** dragenter and dragleave are fired for every element crossed: count them. */
	let dragDepth = $state(0);

	function onKeydown(event: KeyboardEvent) {
		if (isShortcut(event, 'l')) picker.open();
		else if (isShortcut(event, 'h')) toggleSidebar();
	}

	function toggleSidebar() {
		// The focus would be lost with the sidebar: leave it on the button that brings it back.
		if ($sidebarIsVisible && document.activeElement?.closest('aside')) {
			document.querySelector<HTMLElement>('#hideSidebarBtn button')?.focus();
		}
		$sidebarIsVisible = !$sidebarIsVisible;
	}

	function onDragEnter(event: DragEvent) {
		// Not for a text or a link of the page
		if (dragDepth || event.dataTransfer?.types.includes('Files')) dragDepth++;
	}

	function onDrop(event: DragEvent) {
		event.preventDefault();
		dragDepth = 0;
		loadVideo(event.dataTransfer?.files);
	}

	$effect(() => {
		document.body.classList.toggle('dragover', dragDepth > 0);
	});
</script>

<svelte:window
	onkeydown={onKeydown}
	ondragenter={onDragEnter}
	ondragleave={() => (dragDepth = Math.max(0, dragDepth - 1))}
	ondragover={(event) => event.preventDefault()}
	ondrop={onDrop}
/>

<div class="border-surface-300-600-token z-10 flex w-full items-center">
	<div id="hideSidebarBtn">
		<SidebarToggle />
	</div>
	<SelectVideoFile bind:this={picker} />
	<button
		onclick={() => ($mediaInfoView = !$mediaInfoView)}
		class="min-w-16 cursor-pointer rounded-none border-0 px-6 py-4 shadow-2xl transition-all duration-300 hover:opacity-100 {$mediaInfoView
			? 'variant-filled-primary opacity-100 hover:variant-filled-secondary'
			: 'variant-glass-surface opacity-50 hover:variant-filled-primary'}"
		title={$mediaInfoView ? 'Hide Video File Detailed Info' : 'Show Video File Detailed Info'}
	>
		<Icon icon={$mediaInfoView ? faCircleInfo : faInfo} />
	</button>
</div>
