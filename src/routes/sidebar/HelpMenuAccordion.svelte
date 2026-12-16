<script lang="ts">
	import Icon from '#lib/Icon.svelte';
	import { faStar } from '@fortawesome/free-solid-svg-icons/faStar';
	import { faQuestion } from '@fortawesome/free-solid-svg-icons/faQuestion';
	import { getDrawerStore } from '@skeletonlabs/skeleton';
	import { Accordion, AccordionItem } from '@skeletonlabs/skeleton';
	const drawerStore = getDrawerStore();

	const drawerConfig = {
		position: 'right' as const, // or 'left', 'top', or 'bottom'
		// Never the full width: a click beside it closes it
		width: 'w-5/6 md:w-1/2 xl:w-1/3'
	};

	const HelpGeneralDrawer = { id: 'help-general', ...drawerConfig };
	const HelpPrivacyDrawer = { id: 'help-privacy-policy', ...drawerConfig };
	const HelpLicenseDrawer = { id: 'help-license', ...drawerConfig };
	const HelpSupportThisProjectDrawer = { id: 'help-support-this-project', ...drawerConfig };
	const HelpDAWConfigurationDrawer = { id: 'help-daw-configuration', ...drawerConfig };
</script>

<Accordion spacing="space-y-0" padding="px-4 py-2" rounded="rounded-none" transitions>
	<AccordionItem
		class="border-surface-300-600-token border-b"
		hover="transition-all variant-glass-surface hover:bg-surface-600-300-token hover:text-surface-50-900-token"
	>
		<svelte:fragment slot="lead"><Icon icon={faStar} class="w-4 text-center" /></svelte:fragment>
		<svelte:fragment slot="summary"><span class="font-bold">About</span></svelte:fragment>
		<svelte:fragment slot="content">
			<div class="space-y-4 pl-9 pt-2">
				<button
					class="anchor w-full text-left"
					on:click={() => {
						drawerStore.open(HelpSupportThisProjectDrawer);
					}}
				>
					Support this project
				</button>
				<button
					class="anchor w-full text-left"
					on:click={() => {
						drawerStore.open(HelpLicenseDrawer);
					}}
				>
					License
				</button>
				<button
					title="Privacy Policy. This app doesn't collect any information. No analytics, no cookies, no ads."
					class="anchor w-full text-left"
					on:click={() => {
						drawerStore.open(HelpPrivacyDrawer);
					}}
				>
					Privacy Policy
				</button>
			</div>
			<span class="block"></span>
		</svelte:fragment>
	</AccordionItem>
	<AccordionItem
		class="border-surface-300-600-token border-b"
		hover="transition-all variant-glass-surface hover:bg-surface-600-300-token hover:text-surface-50-900-token"
	>
		<svelte:fragment slot="lead">
			<Icon icon={faQuestion} class="w-4 text-center" />
		</svelte:fragment>
		<svelte:fragment slot="summary"><span class="font-bold">Help</span></svelte:fragment>
		<svelte:fragment slot="content">
			<div class="space-y-4 pl-9 pt-2">
				<button
					class="anchor block w-full text-left"
					on:click={() => {
						drawerStore.open(HelpGeneralDrawer);
					}}
				>
					General
				</button>
				<button
					class="anchor block w-full text-left"
					on:click={() => {
						drawerStore.open(HelpDAWConfigurationDrawer);
					}}
				>
					DAW Configuration
				</button>
			</div>
			<span class="block"></span>
		</svelte:fragment>
	</AccordionItem>
</Accordion>
