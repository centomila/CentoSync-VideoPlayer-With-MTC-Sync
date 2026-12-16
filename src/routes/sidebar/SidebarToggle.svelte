<script lang="ts">
	import { sidebarIsVisible } from '#lib/stores.js';
	import Icon from '#lib/Icon.svelte';
	import { faAngleLeft } from '@fortawesome/free-solid-svg-icons/faAngleLeft';
	import { faAngleRight } from '@fortawesome/free-solid-svg-icons/faAngleRight';
</script>

<button
	onclick={() => ($sidebarIsVisible = !$sidebarIsVisible)}
	class="variant-glass-surface min-w-16 cursor-pointer rounded-none border-0 px-6 py-4 opacity-50 shadow-2xl transition-all duration-300 hover:variant-filled-tertiary hover:opacity-100"
	title={$sidebarIsVisible ? 'Hide sidebar (H)' : 'Show sidebar (H)'}
>
	<Icon icon={$sidebarIsVisible ? faAngleLeft : faAngleRight} />
</button>
