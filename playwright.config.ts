import { defineConfig } from '@playwright/test';

export default defineConfig({
	testDir: 'tests',
	testMatch: '*.spec.ts',
	// The tests measure time: one at a time.
	workers: 1,
	use: {
		baseURL: 'http://localhost:4173',
		// The installed Chrome: it has the video codecs that Chromium lacks.
		channel: 'chrome'
	},
	webServer: {
		command: 'npm run build && npm run preview',
		port: 4173,
		reuseExistingServer: true
	}
});
