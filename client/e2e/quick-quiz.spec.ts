import { expect, test } from '@playwright/test';

const question = (i: number) => ({
  id: `q${i}`,
  type: 'transfer',
  prompt: `Testovací otázka ${i}`,
  detail: [],
  imageUrl: null,
  options: ['a', 'b', 'c', 'd'].map((id) => ({
    id,
    label: `Možnost ${id.toUpperCase()}`,
    sub: null,
    imageUrl: null,
  })),
  answer: 'a',
  explanation: `Vysvětlení ${i}`,
});

test('rychlý kvíz: body za správnou odpověď, vyhodnocení a rekord', async ({ page }) => {
  await page.route('**/api/quiz/questions*', (route) =>
    route.fulfill({ json: { success: true, data: [question(1), question(2)] } }),
  );
  await page.goto('/quiz');

  await expect(page.getByText('Otázka 1 / 2')).toBeVisible();
  await page.getByRole('button', { name: /Možnost A/ }).click();
  await expect(page.locator('.q-option.correct')).toContainText('Možnost A');
  await expect(page.getByText('Vysvětlení 1')).toBeVisible();
  await page.getByRole('button', { name: 'Další otázka' }).click();

  await expect(page.getByText('Otázka 2 / 2')).toBeVisible();
  await page.getByRole('button', { name: /Možnost B/ }).click();
  await expect(page.locator('.q-option.wrong')).toContainText('Možnost B');
  await page.getByRole('button', { name: 'Výsledky' }).click();

  await expect(page.getByText('Správně 1 z 2 · nový rekord!')).toBeVisible();
  const best = Number(await page.evaluate(() => localStorage.getItem('quick-quiz-best')));
  expect(best).toBeGreaterThan(900); // 500 + bonus za rychlost
});
