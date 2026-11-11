import { test, expect, type Page } from '@playwright/test';

/**
 * End-to-end browser tests (R1-R14) against the live sandbox. Two levels:
 *  1) login + navigation smoke — proves the real app boots under Amplify auth and every screen renders
 *  2) describe -> generate -> draft — proves the full generation path works through the actual UI
 */

const EMAIL = process.env.E2E_EMAIL ?? 'skillstudio-test-a@example.com';
const PASSWORD = process.env.E2E_PASSWORD ?? 'TestPass123!';

async function login(page: Page) {
  await page.goto('/');
  await page.locator('input[name="username"]').fill(EMAIL);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator('button[type="submit"]').click();
  await expect(page.getByRole('heading', { name: 'Skill Studio' })).toBeVisible({ timeout: 25_000 });
}

test('login + navigate all screens (smoke)', async ({ page }) => {
  await login(page);

  // Describe is the default screen
  await expect(page.getByRole('button', { name: 'Generate skill' })).toBeVisible();

  // Library renders the owner-scoped list
  await page.getByRole('button', { name: 'Library' }).click();
  await expect(page.getByRole('heading', { name: 'Your skills' })).toBeVisible();

  // Back to Describe
  await page.getByRole('button', { name: 'Describe' }).click();
  await expect(page.getByRole('button', { name: 'Generate skill' })).toBeVisible();
});

test('describe -> generate -> draft (live backend)', async ({ page }) => {
  await login(page);

  await page.getByLabel(/intent/i).fill('Summarize long support tickets into three concise bullets');
  await page
    .getByLabel(/behavior/i)
    .fill('Read the full ticket thread and output exactly three short bullet points');
  await page
    .getByLabel(/trigger/i)
    .fill('When a support ticket thread exceeds ten messages');

  await page.getByRole('button', { name: 'Generate skill' }).click();

  // On success the flow routes to the Draft screen with a live status.
  await expect(page.getByRole('heading', { name: 'Draft' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('status')).toBeVisible();
});
