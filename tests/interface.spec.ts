import { expect, test, type Page } from '@playwright/test';
import { openApp } from './harness.js';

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
