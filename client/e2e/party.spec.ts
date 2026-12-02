import { type Browser, expect, type Page, test } from '@playwright/test';

const API = 'http://localhost:3001';

test.describe.configure({ mode: 'serial' });

const newPlayer = async (browser: Browser) =>
  (await browser.newContext({ locale: 'cs-CZ' })).newPage();

const createRoom = async (page: Page, name: string, mode: 'Párty kvíz' | 'Společná mřížka') => {
  await page.goto('/party');
  await page.getByRole('textbox', { name: 'Přezdívka' }).fill(name);
  await page.getByText(mode, { exact: true }).click();
  if (mode === 'Párty kvíz') await page.getByText('5', { exact: true }).click();
  await page.getByRole('button', { name: 'Založit místnost' }).click();
  await expect(page).toHaveURL(/\/party\/[A-Z]{4}$/);
  return page.url().slice(-4);
};

const joinRoom = async (page: Page, code: string, name: string) => {
  await page.goto(`/party/${code}`);
  await page.getByRole('textbox', { name: 'Přezdívka' }).fill(name);
  await page.getByRole('button', { name: 'Připojit se' }).click();
};

const roomToken = (page: Page, code: string) =>
  page.evaluate((c) => sessionStorage.getItem(`party-token-${c}`), code);

test('párty kvíz: dva hráči odehrají hru až do vyhlášení vítěze', async ({ browser }) => {
  test.setTimeout(120_000);
  const host = await newPlayer(browser);
  const guest = await newPlayer(browser);

  const code = await createRoom(host, 'Alfa', 'Párty kvíz');
  await joinRoom(guest, code, 'Beta');
  await expect(host.getByText('Beta')).toBeVisible();
  await expect(guest.getByText('Čekáme, až zakladatel spustí hru…')).toBeVisible();

  await host.getByRole('button', { name: 'Spustit hru' }).click();

  for (let round = 1; round <= 5; round++) {
    for (const page of [host, guest]) {
      await expect(page.getByText(`Otázka ${round} / 5`)).toBeVisible({ timeout: 10_000 });
      await page.locator('.q-option').first().click();
    }
    // Odpověděli oba → server hned vyhodnotí.
    await expect(host.getByText('Vyhodnocení')).toBeVisible();
    await expect(host.locator('.q-option.correct')).toHaveCount(1);
  }

  for (const page of [host, guest]) {
    await expect(page.getByText(/^Vítěz: /)).toBeVisible({ timeout: 10_000 });
    await expect(
      page.getByRole('list', { name: 'Pořadí hráčů' }).getByRole('listitem'),
    ).toHaveCount(2);
  }
  await expect(guest.getByText('Odvetu spouští zakladatel.')).toBeVisible();
  await expect(host.getByRole('button', { name: 'Odveta' })).toBeVisible();
});

test('společná mřížka: tip spoluhráče se objeví i u ostatních', async ({ browser }) => {
  const host = await newPlayer(browser);
  const guest = await newPlayer(browser);

  const code = await createRoom(host, 'Alfa', 'Společná mřížka');
  await joinRoom(guest, code, 'Beta');
  await expect(host.getByText('11 společných pokusů')).toBeVisible();
  await host.getByRole('button', { name: 'Spustit hru' }).click();
  await expect(guest.getByRole('grid', { name: 'Mřížka klubů' })).toBeVisible();

  // Správnou odpověď pro první políčko zjistíme přes API.
  const token = await roomToken(guest, code);
  const state = await (
    await guest.request.get(`${API}/api/rooms/${code}`, {
      headers: { 'X-Room-Token': token ?? '' },
    })
  ).json();
  const { rows, cols } = state.data.grid;
  const solutions = await (
    await guest.request.get(`${API}/api/quiz/grid/solutions?row=${rows[0].id}&col=${cols[0].id}`)
  ).json();
  const answer: string = solutions.data[0].name;

  await guest.locator('button.grid-cell').first().click();
  await guest.getByRole('dialog').getByRole('combobox').fill(answer);
  await guest.locator('.ant-select-item-option', { hasText: answer }).first().click();
  await expect(guest.getByText(`${answer} – správně!`)).toBeVisible();

  const firstCell = host.getByRole('gridcell').first();
  await expect(firstCell).toContainText(answer);
  await expect(firstCell).toContainText('Beta');
  await expect(host.locator('.grid-corner')).toContainText('10');
});

test('neexistující místnost ukáže chybu', async ({ page }) => {
  await page.goto('/party/QQQQ');
  await page.getByRole('textbox', { name: 'Přezdívka' }).fill('Gama');
  await page.getByRole('button', { name: 'Připojit se' }).click();
  await expect(page.getByText('Místnost neexistuje nebo už skončila')).toBeVisible();
});
