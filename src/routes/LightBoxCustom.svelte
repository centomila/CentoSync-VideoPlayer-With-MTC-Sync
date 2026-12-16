<script lang="ts">
	let { imgSrc, imgAlt }: { imgSrc: string; imgAlt: string } = $props();

	let dialog: HTMLDialogElement;
</script>

<button
	type="button"
	class="bg-surface-50-900-token w-full cursor-zoom-in rounded p-1 transition-all hover:brightness-110"
	onclick={() => dialog.showModal()}
>
	<img src={imgSrc} alt={imgAlt} title={imgAlt} class="block w-full" loading="lazy" />
	<span class="block p-2 text-center">{imgAlt}</span>
</button>

<dialog
	bind:this={dialog}
	class="bg-surface-50-900-token max-h-[95dvh] max-w-[95dvw] rounded p-1 backdrop:bg-black/70"
>
	<button type="button" class="cursor-zoom-out" onclick={() => dialog.close()} title="Close">
		<img src={imgSrc} alt={imgAlt} class="max-h-[90dvh] max-w-full" loading="lazy" />
	</button>
</dialog>
