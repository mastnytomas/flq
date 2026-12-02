import { expect, test } from '@playwright/test';

const item = (key: string, title: string, value: number) => ({
  key,
  playerId: null,
  title,
  subtitle: 'test',
  detail: null,
  imageUrl: null,
  value,
});

test.beforeEach(async ({ page }) => {
  // Deterministická řada hodnot: 10 → 20 (vyšší) → 5 (nižší) …
  await page.route('**/api/quiz/higher-lower*', (route) =>
    route.fulfill({
      json: {
        success: true,
        data: {
          category: 'market',
          metric: 'test',
          items: [
            item('a', 'Hráč A', 10_000_000),
            item('b', 'Hráč B', 20_000_000),
            item('c', 'Hráč C', 5_000_000),
            ...Array.from({ length: 10 }, (_, i) => item(`x${i}`, `Hráč X${i}`, 1_000_000)),
          ],
        },
      },
    }),
  );
});

test('správný tip přičte bod, špatný ukončí hru a uloží rekord', async ({ page }) => {
  await page.goto('/higher-lower');
  await expect(page.getByRole('heading', { name: 'Hráč A' })).toBeVisible();

  await page.getByRole('button', { name: /Vyšší/ }).click();
  await expect(page.getByRole('heading', { name: 'Hráč C' })).toBeVisible();
  await expect(page.locator('.ant-statistic').first()).toContainText('1');

  // B (20 mil.) vs C (5 mil.) – „vyšší“ je špatně.
  await page.getByRole('button', { name: /Vyšší/ }).click();
  await expect(page.getByText('Konec hry – skóre 1')).toBeVisible();
  await expect(page.getByText('Nový rekord!')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('higher-lower-best-market'))).toBe('1');

  await page.getByRole('button', { name: 'Hrát znovu' }).click();
  await expect(page.getByRole('heading', { name: 'Hráč A' })).toBeVisible();
});

test('kategorie se propisuje do URL', async ({ page }) => {
  await page.goto('/higher-lower');
  await page.getByText('Přestupy', { exact: true }).click();
  await expect(page).toHaveURL(/category=transfer/);
});
