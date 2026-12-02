import { expect, test } from '@playwright/test';

test('kariérní cesta: vzdání odhalí hráče a započte statistiku', async ({ page }) => {
  await page.goto('/career');
  await expect(page.getByText(/Kariéra \(\d+ klubů\)/)).toBeVisible();

  await page.getByRole('button', { name: 'Vzdát se' }).click();
  await expect(page.getByText('Tentokrát to nevyšlo.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Další hráč' })).toBeVisible();

  const stats = await page.evaluate(() => JSON.parse(localStorage.getItem('career-stats') ?? '{}'));
  expect(stats).toMatchObject({ played: 1, won: 0 });
});

test('kariérní cesta: našeptávač najde hráče bez diakritiky', async ({ page }) => {
  await page.goto('/career');
  await page.getByRole('combobox', { name: 'Jméno hráče' }).fill('soucek');
  const option = page.locator('.ant-select-item-option', { hasText: 'Tomáš Souček' });
  await expect(option).toBeVisible();
  await option.click();
  await expect(page.getByText('Tip 2 / 6').or(page.getByText(/Správně/))).toBeVisible();
});
