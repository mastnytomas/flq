import { expect, test } from '@playwright/test';

test('domovská stránka nabízí všechny herní módy', async ({ page }) => {
  await page.goto('/');
  for (const title of [
    'Hádej sestavu',
    'Kariérní cesta',
    'Vyšší, nebo nižší?',
    'Vlastní sestava',
  ]) {
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
  }
});

test('náhodný zápas otevře hřiště se sestavou', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Náhodný zápas' }).click();
  await expect(page).toHaveURL(/\/match\/\d+\/(home|away)/);
  await expect(page.locator('.pitch-player')).toHaveCount(11);
  expect(errors).toEqual([]);
});
