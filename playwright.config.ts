import { defineConfig } from '@playwright/test';

// Another port lets two checkouts run the tests at the same time
const port = Number(process.env.TEST_PORT) || 4173;

export default defineConfig({
	testDir: 'tests',
	testMatch: '*.spec.ts',
	// The tests measure time: one at a time.
	workers: 1,
	use: {
		baseURL: `http://localhost:${port}`,
		// The installed Chrome: it has the video codecs that Chromium lacks.
		channel: 'chrome'
	},
	webServer: {
		command: `npm run build && npm run preview -- --port ${port} --strictPort`,
		port,
		reuseExistingServer: true
	}
});
