import { readFileSync } from 'node:fs';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

const { version } = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8'));

export default defineConfig({
	plugins: [sveltekit({ adapter: adapter() })],
	// Skeleton has a selector that is invalid CSS: skip it, as browsers do, instead of failing.
	css: { lightningcss: { errorRecovery: true } },
	define: { __APP_VERSION__: JSON.stringify(version) },
	// The player and MediaInfo are big, but loaded after the page is shown.
	build: { chunkSizeWarningLimit: 700 },
	test: {
		include: ['src/**/*.test.ts']
	}
});
