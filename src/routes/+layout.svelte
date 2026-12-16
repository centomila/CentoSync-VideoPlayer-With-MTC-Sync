<script lang="ts">
	import '../app.css';
	import { onMount, tick, type Component, type Snippet } from 'svelte';
	import { Drawer, getDrawerStore, initializeStores } from '@skeletonlabs/skeleton';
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
