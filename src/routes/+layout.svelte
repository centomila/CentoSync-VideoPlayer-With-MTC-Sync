<script lang="ts">
	import '../app.css';
	import { onMount, type Component, type Snippet } from 'svelte';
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
</script>

<Drawer zIndex="z-50">
	{#if $drawerStore.id && pages[$drawerStore.id]}
		{#await pages[$drawerStore.id]() then { default: Page }}
			<Page />
		{/await}
	{/if}
</Drawer>

<div class="flex min-h-screen">
	<Sidebar />

	<main class="w-full min-w-0 p-0">
		{@render children()}
	</main>
</div>
