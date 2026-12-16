import { expect, test, type Page } from '@playwright/test';
import { CLIP, loadClip, openApp, PORT_2 } from './harness.js';

async function openHelp(page: Page, name: string) {
	await page.getByRole('button', { name: 'Help', exact: true }).click();
	const button = page.getByRole('button', { name, exact: true });
	await button.focus();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('dialog')).toBeVisible();
	return button;
}

test('help: the keyboard goes into the page and comes back when it closes', async ({ page }) => {
	await openApp(page);
	const button = await openHelp(page, 'DAW Configuration');
	await expect(page.getByRole('dialog', { name: 'DAW Configuration' })).toBeVisible();
	await expect(page.locator('.drawer :focus')).toHaveCount(1);
	await page.keyboard.press('Escape');
	await expect(page.locator('.drawer')).toHaveCount(0);
	await expect(button).toBeFocused();
});

test('help: it is against the edges of the window, and a click beside it closes it', async ({
	page
}) => {
	for (const width of [1920, 600]) {
		await page.setViewportSize({ width, height: 800 });
		await openApp(page);
		await openHelp(page, 'General');
		// Against the top, right and bottom edges of the window, once it has slid in
		await expect
			.poll(async () => {
				const box = (await page.getByTestId('drawer').boundingBox())!;
				return [box.y, box.x + box.width, box.height].map(Math.round);
			})
			.toEqual([0, width, 800]);
		await page.mouse.click(20, 400);
		await expect(page.locator('.drawer')).toHaveCount(0);
	}
});

test('sidebar: the theme selector is always in sight and covers nothing', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 600 });
	await openApp(page);
	for (const name of ['Video Player', 'Widgets', 'About', 'Help']) {
		await page.getByRole('button', { name, exact: true }).click();
	}
	await expect(page.locator('#theme-selector')).toBeInViewport({ ratio: 1 });
	// The last link can still be reached, and it isn't left under the selector
	const last = page.getByRole('button', { name: 'DAW Configuration' });
	await last.focus();
	await expect
		.poll(async () => {
			const link = await last.boundingBox();
			const selector = await page.locator('#theme-selector').boundingBox();
			return link!.y + link!.height <= selector!.y;
		})
		.toBe(true);
});

test('help: Escape on an enlarged image leaves the page open', async ({ page }) => {
	await openApp(page);
	await openHelp(page, 'DAW Configuration');
	await page.getByRole('button', { name: 'FL Studio' }).click();
	const zoom = page.getByRole('button', { name: /FL Studio - MTC Mode/ });
	await zoom.click();
	await expect(page.locator('dialog[open]')).toHaveCount(1);
	await page.keyboard.press('Escape');
	await expect(page.locator('dialog[open]')).toHaveCount(0);
	await expect(zoom).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(page.locator('.drawer')).toHaveCount(0);
});

test('offset: the buttons work from the keyboard and have a name', async ({ page }) => {
	await openApp(page);
	await page.getByRole('button', { name: 'Video Player' }).click();
	const seconds = page.locator('#offset-video-seconds');
	await page.getByRole('button', { name: 'Increase offset seconds' }).press('Enter');
	await expect(seconds).toHaveValue('0.01');
	await page.getByRole('button', { name: 'Decrease offset seconds' }).press('Space');
	await expect(seconds).toHaveValue('0');
	await page.getByRole('button', { name: 'Increase offset minutes' }).press('Enter');
	await expect(page.locator('#offset-video-minutes')).toHaveValue('1');
	// One step for a click too, not two
	await page.getByRole('button', { name: 'Increase offset seconds' }).click();
	await expect(seconds).toHaveValue('0.01');
});

test('video: the button to load one is reachable from the keyboard', async ({ page }) => {
	await openApp(page);
	const input = page.locator('main input[type=file]');
	await page.getByRole('button', { name: 'Hide sidebar (H)' }).focus();
	await page.keyboard.press('Tab');
	await expect(input).toBeFocused();
	const chooser = page.waitForEvent('filechooser');
	await page.keyboard.press('Enter');
	await (await chooser).setFiles(CLIP);
	await expect(page).toHaveTitle(/clip\.webm$/);
	// The shortcuts still work with the focus left there
	await input.focus();
	await page.keyboard.press('h');
	await expect(page.locator('aside')).toHaveCount(0);
});

test('load: damaged or unknown saved values are ignored', async ({ page }) => {
	await openApp(page);
	await page.evaluate(() => {
		localStorage.setItem('theme', 'gone');
		localStorage.setItem('mtcFrameRate', '48');
		localStorage.setItem('syncModeIsMTC', 'yes');
		localStorage.setItem('videoAlwaysSync', '0');
		localStorage.setItem('videoOffsetSeconds', 'abc');
	});
	await page.getByRole('button', { name: 'Load', exact: true }).click();
	await expect(page.locator('body')).toHaveAttribute('data-theme', 'cento-minimal');
	await expect(page.locator('#theme-selector')).toHaveValue('cento-minimal');
	await expect(page.locator('#mtc-frame-rate')).toHaveValue('auto');
	await expect(page.getByRole('checkbox', { name: 'Always Sync' })).toBeChecked();
	await page.getByRole('button', { name: 'Video Player' }).click();
	await expect(page.locator('#offset-video-seconds')).toHaveValue('0');
});

test('save and load: every setting comes back', async ({ page }) => {
	await openApp(page);
	await page.getByRole('button', { name: 'Video Player' }).click();
	await page.getByRole('button', { name: 'Widgets' }).click();
	const settings = async () => ({
		values: await page
			.locator('aside select, aside input[type=number]')
			.evaluateAll((items) => items.map((item) => (item as HTMLInputElement).value)),
		checked: await page
			.locator('aside input[type=checkbox]')
			.evaluateAll((items) => items.map((item) => (item as HTMLInputElement).checked))
	});
	await page.locator('#midi-inputs-spp').selectOption(PORT_2);
	await page.locator('#midi-inputs-mtc').selectOption(PORT_2);
	await page.locator('#mtc-frame-rate').selectOption('29.97 DF');
	await page.locator('#theme-selector').selectOption('rocket');
	await page.locator('#offset-video-minutes').fill('-2');
	await page.locator('#offset-video-seconds').fill('1.5');
	// "Video File Detailed Info" is a view, not a setting
	for (const box of await page.locator('aside input[type=checkbox]').all()) {
		const name = await box.evaluate((item: HTMLInputElement) => item.labels?.[0].innerText);
		if (name !== 'Video File Detailed Info') await box.click();
	}
	const saved = await settings();
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await page.reload();
	await page.locator('#midi-inputs-spp').waitFor();
	await page.getByRole('button', { name: 'Load', exact: true }).click();
	await page.getByRole('button', { name: 'Video Player' }).click();
	await page.getByRole('button', { name: 'Widgets' }).click();
	await expect.poll(settings).toEqual(saved);
});

test('help: its copies of the controls have their own ids', async ({ page }) => {
	await openApp(page);
	await openHelp(page, 'General');
	await expect(page.locator('.drawer #help-midi-inputs-mtc')).toBeVisible();
	const repeated = await page.locator('[id]').evaluateAll((items) => {
		const ids = items.map((item) => item.id);
		return ids.filter((id, index) => id && ids.indexOf(id) !== index);
	});
	expect(repeated).toEqual([]);
});

test('screen readers: the theme menu and the sync mode have a name', async ({ page }) => {
	await openApp(page);
	await expect(page.getByRole('combobox', { name: 'Theme' })).toBeVisible();
	await expect(page.getByRole('radiogroup', { name: 'Sync Mode' })).toBeVisible();
});

test('sidebar: hiding it with H does not lose the focus', async ({ page }) => {
	await openApp(page);
	await page.getByRole('button', { name: 'Save', exact: true }).focus();
	await page.keyboard.press('h');
	await expect(page.locator('aside')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Show sidebar (H)' })).toBeFocused();
});

test('help: links to other sites open in another tab, so the video stays', async ({ page }) => {
	await openApp(page);
	for (const name of ['General', 'DAW Configuration', 'Support this project']) {
		if (name === 'Support this project') {
			await page.getByRole('button', { name: 'About', exact: true }).click();
			await page.getByRole('button', { name }).click();
		} else await openHelp(page, name);
		if (name === 'DAW Configuration') {
			await page.getByRole('button', { name: 'Ableton Live' }).click();
		}
		await expect(page.getByRole('dialog').locator('h2')).toBeVisible();
		await expect(page.locator('.drawer a[href^="http"]:not([target="_blank"])')).toHaveCount(0);
		await page.keyboard.press('Escape');
		await expect(page.locator('.drawer')).toHaveCount(0);
		if (name === 'General') await page.getByRole('button', { name: 'Help', exact: true }).click();
		if (name === 'DAW Configuration') {
			await page.getByRole('button', { name: 'Help', exact: true }).click();
		}
	}
});

test('help: says where the widgets are', async ({ page }) => {
	await openApp(page);
	await openHelp(page, 'General');
	await expect(page.getByRole('dialog')).toContainText('Below the video, there are 4 widgets');
	const video = (await page.locator('#video-container').boundingBox())!;
	const widget = (await page.locator('#elapsedFrames').boundingBox())!;
	expect(widget.y).toBeGreaterThanOrEqual(video.y + video.height);
});

test('widgets: the longest frame rate stays inside its box on a small screen', async ({ page }) => {
	await page.setViewportSize({ width: 768, height: 800 });
	await openApp(page, { rate: 3, format: '29.97' });
	await page.locator('#mtc-frame-rate').selectOption('29.97');
	await page.evaluate(() => window.daw.locate(5));
	const fps = page.getByTitle('29.97', { exact: true });
	await expect(fps).toHaveText('29.97');
	const spare = await fps.evaluate((cell) => {
		const box = cell.closest('.grid')!.parentElement!.parentElement!.getBoundingClientRect();
		const text = document.createRange();
		text.selectNodeContents(cell);
		return box.right - text.getBoundingClientRect().right;
	});
	expect(spare).toBeGreaterThanOrEqual(1);
});

test('video: a file that the browser cannot play says so', async ({ page }) => {
	await openApp(page);
	const message = new Promise<string>((resolve) =>
		page.once('dialog', (dialog) => {
			resolve(dialog.message());
			void dialog.accept();
		})
	);
	await page
		.locator('input[type=file]')
		.first()
		.setInputFiles({ name: 'prores.mov', mimeType: '', buffer: Buffer.from('not a video') });
	expect(await message).toContain('prores.mov');
});

test('help: the shortcuts of the page behind are off', async ({ page }) => {
	await openApp(page);
	const button = await openHelp(page, 'General');
	await page.keyboard.press('h');
	await page.keyboard.press('Escape');
	await expect(page.locator('.drawer')).toHaveCount(0);
	await expect(button).toBeFocused();
	await expect(page.locator('aside')).toBeVisible();
});

test('help: it can be read in a narrow window', async ({ page }) => {
	await page.setViewportSize({ width: 800, height: 800 });
	await openApp(page);
	await openHelp(page, 'General');
	await expect
		.poll(async () => (await page.getByTestId('drawer').boundingBox())!.width)
		.toBeGreaterThan(360);
});

test('widgets: the BPM goes away with its port, also if the list is closed', async ({ page }) => {
	await openApp(page);
	await page.locator('#midi-inputs-spp').selectOption(PORT_2);
	const widgets = page.getByRole('button', { name: 'Widgets', exact: true });
	await widgets.click();
	await page.getByLabel('Clock (BPM)').check();
	await widgets.click();
	await expect(page.getByLabel('Clock (BPM)')).toHaveCount(0);
	await expect(page.locator('main').getByText('BPM')).toHaveCount(1);
	await page.locator('#midi-inputs-spp').selectOption('DISABLED');
	await expect(page.locator('main').getByText('BPM')).toHaveCount(0);
});

test('MIDI settings: red when the port of the chosen mode is missing', async ({ page }) => {
	await openApp(page);
	const title = page.getByText('MIDI Settings', { exact: true });
	await expect(title).not.toHaveClass(/text-error/);
	await page.getByText('SPP', { exact: true }).click();
	await expect(title).toHaveClass(/text-error/);
	await page.locator('#midi-inputs-spp').selectOption(PORT_2);
	await expect(title).not.toHaveClass(/text-error/);
});

test('load: a saved port is shown also when MIDI is refused', async ({ page }) => {
	await page.addInitScript(() => {
		navigator.requestMIDIAccess = async () => {
			throw new DOMException('Refused', 'NotAllowedError');
		};
		localStorage.setItem('selectedMidiInputMTC', 'My port');
	});
	await page.goto('/');
	const port = page.locator('#midi-inputs-mtc');
	await expect(port.locator('option:checked')).toHaveText('MIDI ACCESS NOT GRANTED');
	await expect(page.getByText('MIDI Settings', { exact: true })).toHaveClass(/text-error/);
	await page.getByTitle('Load configuration').click();
	await expect(port.locator('option:checked')).toHaveText('My port (not connected)');
	await expect(page.getByText('MIDI Settings', { exact: true })).toHaveClass(/text-error/);
});

test('MIDI ports: two devices with the same name appear once', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	await openApp(page);
	const plug = (id: string) =>
		page.evaluate((id) => {
			const { midi } = window as unknown as {
				midi: { inputs: Map<string, unknown>; onstatechange: () => void };
			};
			midi.inputs.set(id, { name: 'Twin', id, state: 'connected', close: async () => {} });
			midi.onstatechange();
		}, id);
	await plug('twin 1');
	await plug('twin 2');
	await expect(page.locator('#midi-inputs-mtc option', { hasText: 'Twin' })).toHaveCount(1);
	await page.locator('#midi-inputs-mtc').selectOption('Twin');
	// The messages of both are followed, also of one plugged in later
	await plug('twin 3');
	const heard = await page.evaluate(() => {
		const { midi } = window as unknown as {
			midi: { inputs: Map<string, { name: string; onmidimessage?: unknown }> };
		};
		return [...midi.inputs.values()].filter((i) => i.name === 'Twin' && i.onmidimessage).length;
	});
	expect(heard).toBe(3);
	expect(errors).toEqual([]);
});

test('drag: only files dim the page', async ({ page }) => {
	await openApp(page);
	const enter = (file: boolean) =>
		page.evaluate((file) => {
			const dataTransfer = new DataTransfer();
			if (file) dataTransfer.items.add(new File(['x'], 'a.mp4', { type: 'video/mp4' }));
			else dataTransfer.setData('text/plain', 'text');
			document.body.dispatchEvent(new DragEvent('dragenter', { bubbles: true, dataTransfer }));
		}, file);
	await enter(false);
	await page.waitForTimeout(100);
	await expect(page.locator('body')).not.toHaveClass(/dragover/);
	await enter(true);
	await expect(page.locator('body')).toHaveClass(/dragover/);
});

test('widgets: whole under the video, whatever the size of the window', async ({ page }) => {
	await openApp(page);
	const widgets = page.locator('#stage > :last-child');
	const video = page.locator('#video-container');
	for (const loaded of [false, true]) {
		if (loaded) await loadClip(page);
		for (const [width, height] of [
			[2000, 1000],
			[1280, 720],
			[1920, 500],
			[800, 900]
		]) {
			await page.setViewportSize({ width, height });
			await expect(widgets).toBeInViewport({ ratio: 1 });
			const above = (await video.boundingBox())!;
			const below = (await widgets.boundingBox())!;
			expect(above.height).toBeGreaterThan(100);
			expect(Math.abs(below.y - above.y - above.height)).toBeLessThan(1);
			await expect(page.locator('video')).toHaveJSProperty(
				'offsetHeight',
				Math.round(above.height)
			);
		}
	}
});

test('media info: the page scrolls to it when it opens', async ({ page }) => {
	await openApp(page);
	await loadClip(page);
	const info = page.locator('#mediaInfoView');
	const top = async () => Math.abs(Math.round((await info.boundingBox())!.y));
	await page.getByTitle('Show Video File Detailed Info').click();
	await expect.poll(top).toBe(0);
	await expect(info).toContainText('General');
	await expect.poll(top).toBe(0);
	await page.evaluate(() => scrollTo(0, 0));
	await page.getByTitle('Hide Video File Detailed Info').click();
	await expect(info).toHaveCount(0);
	// The same from the sidebar
	await page.getByRole('button', { name: 'Widgets', exact: true }).click();
	await page.getByLabel('Video File Detailed Info').check();
	await expect.poll(top).toBe(0);
});
