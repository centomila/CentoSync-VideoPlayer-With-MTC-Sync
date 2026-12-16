import { expect, test, type Page } from '@playwright/test';
import { CLIP, openApp } from './harness.js';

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
