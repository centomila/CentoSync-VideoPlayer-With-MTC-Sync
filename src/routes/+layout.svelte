<script lang="ts">
	import '../app.css';
	import { onMount, tick, type Component, type Snippet } from 'svelte';
	import { Drawer, getDrawerStore, initializeStores } from '@skeletonlabs/skeleton';
	import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
	import Icon from '#lib/Icon.svelte';
	import Sidebar from './Sidebar.svelte';
	import { startSync } from '#lib/sync/engine.js';

	let { children }: { children: Snippet } = $props();

	initializeStores();
	const drawerStore = getDrawerStore();

	// The manual is loaded only when it's opened.
	const pages: Record<string, () => Promise<{ default: Component }>> = {
		'help-general': () => import('./helpComponents/HelpGeneralComponent.svelte'),
		'help-privacy-policy': () => import('./helpComponents/HelpPrivacyPolicy.svelte'),
		'help-license': () => import('./helpComponents/HelpLicense.svelte'),
		'help-support-this-project': () => import('./helpComponents/HelpSupportThisProject.svelte'),
		'help-daw-configuration': () => import('./helpComponents/HelpDAWConfiguration.svelte')
	};

	onMount(startSync);

	// The drawer doesn't see a page that is loaded after it has opened: move the focus into it,
	// and give it back to the button when it closes.
	let opener: HTMLElement | null = null;
	onMount(() =>
		drawerStore.subscribe((drawer) => {
			if (drawer.open) opener ??= document.activeElement as HTMLElement;
			else if (opener) {
				opener.focus();
				opener = null;
			}
		})
	);

	function focusPage(node: HTMLElement) {
		// The table of contents is added after the page
		void tick().then(() =>
			node.querySelector<HTMLElement>('a[href], button, input, select')?.focus({
				preventScroll: true
			})
		);
	}
</script>

<Drawer zIndex="z-50" labelledby="drawer-title">
	{#if $drawerStore.id && pages[$drawerStore.id]}
		<!-- No taller and no wider than the margin of the pages: it never covers their text -->
		<div class="sticky top-0 z-10 flex h-0 justify-end">
			<button
				type="button"
				class="m-1 flex h-7 w-7 flex-none items-center justify-center rounded-full hover:variant-filled-primary"
				aria-label="Close"
				title="Close (Esc)"
				onclick={() => drawerStore.close()}
			>
				<Icon icon={faXmark} />
			</button>
		</div>
		{#await pages[$drawerStore.id]() then { default: Page }}
			<div use:focusPage><Page /></div>
		{/await}
	{/if}
</Drawer>

<div class="flex min-h-screen">
	<Sidebar />

	<main class="w-full min-w-0 p-0">
		{@render children()}
	</main>
</div>
