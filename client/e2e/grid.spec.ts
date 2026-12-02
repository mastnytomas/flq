import { expect, type Page, test } from '@playwright/test';

const club = (id: string, name: string) => ({ id, name, logoUrl: null });
const GRID = {
  variant: 'world',
  mode: 'daily',
  date: '2026-01-01',
  rows: [club('R0', 'Klub R0'), club('R1', 'Klub R1'), club('R2', 'Klub R2')],
  cols: [club('C0', 'Klub C0'), club('C1', 'Klub C1'), club('C2', 'Klub C2')],
  answers: [
    [5, 4, 3],
    [6, 7, 8],
    [3, 3, 3],
  ],
};
const PLAYERS = [
  { id: 1, name: 'Správný Hráč', country: 'Czech Republic', born: 1990 },
  { id: 2, name: 'Špatný Hráč', country: 'Czech Republic', born: 1991 },
];

// Deterministické API: hráč 1 patří do každého políčka, hráč 2 nikam.
const mockApi = (page: Page) =>
  page.route('**/api/quiz/**', (route) => {
    const url = new URL(route.request().url());
    const ok = (data: unknown) => route.fulfill({ json: { success: true, data } });
    if (url.pathname.endsWith('/grid')) return ok(GRID);
    if (url.pathname.endsWith('/grid/check'))
      return ok({ correct: url.searchParams.get('player') === '1', answers: 5 });
    if (url.pathname.endsWith('/grid/solutions')) return ok([{ id: 9, name: 'Řešení Hráč' }]);
    if (url.pathname.endsWith('/players/search')) return ok(PLAYERS);
    return route.fallback();
  });

const pickPlayer = async (page: Page, cell: string, name: string) => {
  await page.getByRole('button', { name: `Hráč pro ${cell}` }).click();
  await page.getByRole('dialog').getByRole('combobox').fill('hrac');
  await page.locator('.ant-select-item-option', { hasText: name }).click();
};

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await mockApi(page);
});

test('mřížka: správný a špatný tip, opakovaný hráč a vzdání', async ({ page }) => {
  await page.goto('/grid');
  await expect(page.getByRole('columnheader', { name: 'Klub C2' })).toBeVisible();
  await expect(page.getByText('5 možných odpovědí')).toBeVisible();
  await expect(page.getByText('4 možné odpovědi')).toBeVisible();

  await pickPlayer(page, 'Klub R0 a Klub C0', 'Správný Hráč');
  await expect(page.getByRole('gridcell', { name: 'Klub R0 a Klub C0' })).toContainText(
    'Správný Hráč',
  );

  await pickPlayer(page, 'Klub R1 a Klub C1', 'Špatný Hráč');
  await expect(page.getByText('Špatný Hráč za oba kluby nehrál.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hráč pro Klub R1 a Klub C1' })).toBeVisible();

  // Stejného hráče nelze použít dvakrát – pokus se neodečte.
  await pickPlayer(page, 'Klub R2 a Klub C2', 'Správný Hráč');
  await expect(page.getByText(/už v mřížce je/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.grid-corner')).toContainText('7');

  // Denní stav přežije obnovení stránky.
  await page.reload();
  await expect(page.getByRole('gridcell', { name: 'Klub R0 a Klub C0' })).toContainText(
    'Správný Hráč',
  );

  await page.getByRole('button', { name: 'Vzdát se a ukázat řešení' }).click();
  await expect(page.getByText('Hotovo – 1 / 9')).toBeVisible();
  await expect(page.getByText('Řešení Hráč').first()).toBeVisible();

  await page.getByRole('button', { name: 'Sdílet výsledek' }).click();
  // Schránka ve Windows převádí konce řádků na \r\n.
  const shared = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n');
  expect(shared).toContain('FLQ Fotbalová mřížka 2026-01-01 (Evropské kluby)');
  expect(shared).toContain(['1/9', '🟩⬛⬛', '⬛⬛⬛', '⬛⬛⬛'].join('\n'));
});
