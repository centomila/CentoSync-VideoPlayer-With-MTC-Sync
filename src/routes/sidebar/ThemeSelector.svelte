<script lang="ts">
	import Icon from '#lib/Icon.svelte';
	import { faPalette } from '@fortawesome/free-solid-svg-icons/faPalette';
	import { LightSwitch } from '@skeletonlabs/skeleton';
	import { theme } from '#lib/stores.js';

	const themeList = [
		'cento-minimal',
		'cento-bitwig',
		'skeleton',
		'modern',
		'rocket',
		'seafoam',
		'vintage',
		'sahara',
		'hamlindigo',
		'gold-nouveau',
		'crimson'
	];

	$: if (typeof document !== 'undefined') document.body.dataset.theme = $theme;
</script>

<div class="space-y-2">
	<div class="flex w-full items-center justify-between">
		<label for="theme-selector"><Icon icon={faPalette} /></label>
		<select
			bind:value={$theme}
			class="border-1 select bg-surface-200-700-token border-surface-300-600-token max-w-36 py-1 text-xs capitalize"
			id="theme-selector"
		>
			{#each themeList as t (t)}
				<option value={t}>{t}</option>
			{/each}
		</select>

		<LightSwitch
			title="Dark Mode"
			bgLight="bg-surface-200"
			fillLight="fill-surface-400"
			bgDark="bg-surface-800"
			fillDark="fill-surface-900"
		/>
	</div>
</div>
