// The custom elements of Video.js 10 (<video-player>, <media-…>) in Svelte markup.
import type { HTMLAttributes } from 'svelte/elements';

type CustomElement = HTMLAttributes<HTMLElement> & Record<string, unknown>;

declare module 'svelte/elements' {
	export interface SvelteHTMLElements {
		'video-player': CustomElement;
		[tag: `media-${string}`]: CustomElement;
	}
}
