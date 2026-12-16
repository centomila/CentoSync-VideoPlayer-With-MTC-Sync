// Found by a review of the engine. Bugs are marked with `test.fail()`: remove it with the fix.
// Most are in src/lib/sync/engine.test.ts.
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { CLIP, loadClip, openApp, PORT_2 } from './harness.js';

// Ableton Live and others send no clock while stopped: the tempo changed meanwhile is ignored.
test('BUG: SPP, a tempo changed while the clock is stopped', async ({ page }) => {
	test.fail();
	await openApp(page, { clock: true, clockWhileStopped: false, bpm: 120 });
	await page.locator('#midi-inputs-spp').selectOption(PORT_2);
	await page.getByText('SPP', { exact: true }).click();
	await loadClip(page);
	await page.evaluate(() => window.daw.play());
	await page.waitForTimeout(4000);
	await page.evaluate(() => window.daw.stop());
	await page.waitForTimeout(500);
	await page.evaluate(() => {
		window.daw.options.bpm = 100;
		window.daw.locate((96 * 15) / 100);
		window.daw.play();
	});
	await page.waitForTimeout(5000);
	const error = await page.evaluate(
		() => window.video.currentTime - window.daw.at(performance.now())
	);
	console.log('Error', error);
	expect(Math.abs(error)).toBeLessThan(0.1);
});

// Files recorded by the browser or by a capture program that was interrupted have no duration.
test('a file without duration is followed, also after its end', async ({ page }) => {
	await openApp(page);
	const buffer = readFileSync(CLIP);
	const duration = buffer.indexOf(Buffer.from([0x44, 0x89, 0x88]));
	expect(duration).toBeGreaterThan(0);
	// The element becomes a void one of the same length
	buffer[duration] = 0xec;
	buffer[duration + 1] = 0x89;
	await page
		.locator('input[type=file]')
		.first()
		.setInputFiles({ name: 'clip.webm', mimeType: 'video/webm', buffer });
	await page.waitForFunction(() => (document.querySelector('video')?.readyState ?? 0) >= 2);
	const look = () =>
		page.evaluate(() => {
			const video = document.querySelector('video')!;
			const error = video.currentTime - window.daw.at(performance.now());
			return {
				duration: String(video.duration),
				time: video.currentTime,
				error,
				paused: video.paused
			};
		});
	expect((await look()).duration).toBe('Infinity');
	await page.evaluate(() => (window.daw.locate(5), window.daw.play()));
	await page.waitForTimeout(3000);
	let state = await look();
	expect(Math.abs(state.error)).toBeLessThan(0.1);
	await page.evaluate(() => {
		window.seeks = 0;
		document.querySelector('video')!.addEventListener('seeking', () => window.seeks++);
		window.daw.locate(60);
	});
	await page.waitForTimeout(3000);
	expect(await page.evaluate(() => window.seeks)).toBeLessThan(5);
	await page.evaluate(() => window.daw.locate(10));
	await page.waitForTimeout(3000);
	state = await look();
	expect(Math.abs(state.error)).toBeLessThan(0.1);
});
