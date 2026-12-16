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
