import { expect, test, type Page } from '@playwright/test';
import { loadClip, measure, openApp, PORT, PORT_2 } from './harness.js';

// A frame lasts 33 ms, and is on time if it's shown during its own interval (± one screen refresh).
async function expectSynced(page: Page, { settle = 1500, time = 1500, offset = 0 } = {}) {
	const result = await measure(page, settle, time, offset);
	console.log(test.info().title, JSON.stringify(result));
	expect(result.frames).toBeGreaterThan((time / 1000) * 20);
	expect(Math.abs(result.median)).toBeLessThan(34);
	expect(result.p95 - result.p5).toBeLessThan(50);
	expect(result.seeks).toBe(0);
}

const currentTime = (page: Page) => page.evaluate(() => window.video.currentTime);
const paused = (page: Page) => page.evaluate(() => window.video.paused);

async function useSpp(page: Page) {
	await page.locator('#midi-inputs-spp').selectOption(PORT_2);
	await page.getByText('SPP', { exact: true }).click();
}

for (const [rate, name] of ['24', '25', '29.97', '30'].entries()) {
	test(`MTC ${name}: locate, play, stop`, async ({ page }) => {
		await openApp(page, { rate });
		await loadClip(page);
		await page.evaluate(() => window.daw.locate(5));
		await expect.poll(() => currentTime(page)).toBeCloseTo(5, 1);
		expect(await paused(page)).toBe(true);

		await page.evaluate(() => window.daw.play());
		await expectSynced(page);

		await page.evaluate(() => window.daw.stop());
		await expect.poll(() => paused(page)).toBe(true);
		const position = await page.evaluate(() => window.daw.at(performance.now()));
		await expect
			.poll(async () => Math.abs((await currentTime(page)) - position))
			.toBeLessThan(0.04);
	});
}

// Two minutes into the song, where the wrong reading is 120 ms off
async function playLate(page: Page, start: number) {
	await page.getByText('Video Player', { exact: true }).click();
	await page.locator('#offset-video-seconds').fill('-110');
	await page.evaluate((start) => (window.daw.locate(start), window.daw.play()), start);
}

// Each start is on a frame. A full frame says no more than that, and with a lead the rest can't be
// told from it: the video would be late by that much, up to a frame, on top of what is measured here.
for (const [format, rate, start] of [
	['23.976', 0, (2758 * 1001) / 24000],
	['29.97', 3, (3448 * 1001) / 30000],
	['29.97', 2, (3508 * 1001) / 30000], // Known after the change of minute, at 120 s
	['29.97 Bitwig', 2, 115],
	['29', 2, 115]
] as const) {
	test(`MTC ${format} with rate code ${rate}: recognized while playing`, async ({ page }) => {
		await openApp(page, { rate, format, lead: 53 });
		await loadClip(page);
		await playLate(page, start);
		await expectSynced(page, { settle: 9000, offset: -110000 });
		await expect(page.locator('#mtc-frame-rate option').first()).toHaveText(`Auto (${format})`);
	});
}

test('MTC: a frame rate chosen by hand is right at once, also when stopped', async ({ page }) => {
	await openApp(page, { rate: 2, format: '29.97' });
	await loadClip(page);
	await playLate(page, 115);
	await page.evaluate(() => window.daw.stop());
	await page.evaluate(() => window.daw.locate(115));
	await page.waitForTimeout(500);
	expect(await currentTime(page)).toBeLessThan(4.95);
	await page.locator('#mtc-frame-rate').selectOption('29.97');
	await expect.poll(async () => Math.abs((await currentTime(page)) - 5)).toBeLessThan(0.035);
	await page.evaluate(() => window.daw.play());
	await expectSynced(page, { offset: -110000 });
});

test('MTC: a long latency between timecode and Start is removed', async ({ page }) => {
	await openApp(page, { lead: 158, returnTo: 5 });
	await loadClip(page);
	await page.evaluate(() => window.daw.locate(5));
	await page.evaluate(() => window.daw.play());
	await expectSynced(page);
	await page.evaluate(() => window.daw.stop());
	await expect.poll(() => currentTime(page)).toBeCloseTo(5, 2);
});

test('MTC: a jump during playback is followed', async ({ page }) => {
	await openApp(page);
	await loadClip(page);
	await page.evaluate(() => window.daw.play());
	await page.waitForTimeout(1000);
	await page.evaluate(() => window.daw.locate(25));
	await expectSynced(page);
	expect(await currentTime(page)).toBeGreaterThan(25);
});

test('MTC as sent by Bitwig: timecode ahead of Start and Stop, return on stop', async ({
	page
}) => {
	await openApp(page, { lead: 53, returnTo: 5 });
	await loadClip(page);
	await page.evaluate(() => window.daw.locate(5));
	for (let i = 0; i < 2; i++) {
		await page.evaluate(() => window.daw.play());
		await expectSynced(page);
		await page.evaluate(() => window.daw.stop());
		await expect.poll(() => paused(page)).toBe(true);
		await expect.poll(() => currentTime(page)).toBeCloseTo(5, 2);
	}
	await page.evaluate(() => (window.daw.play(), undefined));
	await page.waitForTimeout(1000);
	await page.evaluate(() => window.daw.locate(20));
	await expectSynced(page);
});

test('MTC: Alternative Start/Stop needs no transport messages', async ({ page }) => {
	await openApp(page, { transportMessages: false });
	await loadClip(page);
	await page.getByText('Alternative Start/Stop').click();
	await page.evaluate(() => (window.daw.locate(8), window.daw.play()));
	await expectSynced(page);
	await page.evaluate(() => window.daw.stop());
	await expect.poll(() => paused(page)).toBe(true);
});

test('offset: applied, and the video waits while the position is before its start', async ({
	page
}) => {
	await openApp(page);
	await loadClip(page);
	await page.getByText('Video Player', { exact: true }).click();
	await page.locator('#offset-video-seconds').fill('-2.5');
	await page.evaluate(() => window.daw.play());
	await page.waitForTimeout(1500);
	expect(await paused(page)).toBe(true);
	expect(await currentTime(page)).toBe(0);
	await expectSynced(page, { settle: 2500, offset: -2500 });
});

test('a video loaded while the DAW plays joins it', async ({ page }) => {
	await openApp(page);
	await page.evaluate(() => (window.daw.locate(3), window.daw.play()));
	await page.waitForTimeout(500);
	await loadClip(page);
	await expectSynced(page);
});

test('the video stops at its end, and comes back', async ({ page }) => {
	await openApp(page);
	await loadClip(page);
	await page.evaluate(() => (window.daw.locate(39), window.daw.play()));
	await page.waitForTimeout(2500);
	expect(await paused(page)).toBe(true);
	await page.evaluate(() => window.daw.locate(10));
	await expectSynced(page);
});

test('pausing the video by hand is respected until it is played again', async ({ page }) => {
	await openApp(page);
	await loadClip(page);
	await page.evaluate(() => window.daw.play());
	await page.waitForTimeout(800);
	await page.evaluate(() => window.video.pause());
	await page.waitForTimeout(500);
	expect(await paused(page)).toBe(true);
	await page.evaluate(() => window.video.play());
	await expectSynced(page);
});

test('many stops and starts leave nothing behind', async ({ page }) => {
	await openApp(page);
	await loadClip(page);
	for (let i = 0; i < 15; i++) {
		await page.evaluate(() => (window.daw.play(), undefined));
		await page.waitForTimeout(150);
		await page.evaluate(() => window.daw.stop());
		await page.waitForTimeout(i % 2 ? 5 : 100);
	}
	await page.evaluate(() => window.daw.play());
	await expectSynced(page);
});

for (const bpm of [120, 97.5]) {
	test(`SPP at ${bpm} BPM: continue from a position, then from the start`, async ({ page }) => {
		await openApp(page, { clock: true, bpm });
		await useSpp(page);
		await loadClip(page);
		// Sixteenth 80: the Song Position Pointer is exact there
		await page.evaluate((bpm) => window.daw.locate((80 * 15) / bpm), bpm);
		// The tempo is known after 4 beats
		await expect.poll(() => currentTime(page), { timeout: 5000 }).toBeCloseTo((80 * 15) / bpm, 1);
		await page.waitForTimeout(1500);
		await page.evaluate(() => window.daw.play());
		await expectSynced(page);
		await page.evaluate(() => (window.daw.stop(), window.daw.locate(0), window.daw.play()));
		await expectSynced(page);
		expect(await currentTime(page)).toBeLessThan(6);
	});
}

test('settings survive save and load, decimals included', async ({ page }) => {
	await openApp(page);
	await page.getByText('Video Player', { exact: true }).click();
	await page.locator('#offset-video-seconds').fill('1.25');
	await page.locator('#midi-inputs-mtc').selectOption(PORT_2);
	await page.locator('#mtc-frame-rate').selectOption('29.97 DF');
	await page.getByRole('button', { name: 'Save' }).click();
	await page.reload();
	await expect(page.locator('#midi-inputs-mtc')).toHaveValue(PORT);
	await page.getByRole('button', { name: 'Load', exact: true }).click();
	await expect(page.locator('#midi-inputs-mtc')).toHaveValue(PORT_2);
	await expect(page.locator('#mtc-frame-rate')).toHaveValue('29.97 DF');
	await page.getByText('Video Player', { exact: true }).click();
	await expect(page.locator('#offset-video-seconds')).toHaveValue('1.25');
});

test('a device plugged in later keeps the selected port', async ({ page }) => {
	await openApp(page);
	await page.locator('#midi-inputs-mtc').selectOption(PORT_2);
	await page.evaluate(() => {
		const { midi } = window as unknown as {
			midi: { inputs: Map<string, unknown>; onstatechange: () => void };
		};
		const port = { name: 'New device', id: 'new', state: 'connected', close: async () => {} };
		midi.inputs.set('new', port);
		midi.onstatechange();
	});
	await expect(page.locator('#midi-inputs-mtc option')).toContainText([
		'DISABLED',
		PORT,
		PORT_2,
		'New device'
	]);
	await expect(page.locator('#midi-inputs-mtc')).toHaveValue(PORT_2);
});

test('every help page opens, shortcuts ignore text fields', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	await openApp(page);
	await page.getByText('Help', { exact: true }).click();
	await page.getByText('About', { exact: true }).click();
	const titles = {
		General: 'Help General',
		'DAW Configuration': 'DAW Configuration',
		License: 'License',
		'Privacy Policy': 'Privacy Policy',
		'Support this project': 'Support This Project'
	};
	for (const [link, title] of Object.entries(titles)) {
		await page.getByRole('button', { name: link, exact: true }).click();
		await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(page.getByRole('heading', { name: title, exact: true })).toBeHidden();
	}
	await page.keyboard.press('h');
	await expect(page.locator('aside')).toBeHidden();
	await page.keyboard.press('h');
	await expect(page.locator('aside')).toBeVisible();
	await page.getByText('Video Player', { exact: true }).click();
	await page.locator('#offset-video-seconds').press('h');
	await expect(page.locator('aside')).toBeVisible();
	expect(errors).toEqual([]);
});
