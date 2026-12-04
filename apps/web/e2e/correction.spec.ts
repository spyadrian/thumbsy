import { expect, test } from '@playwright/test';

// The first sample question, from samples/questions/lighthouse-steps.json.
const wording =
  'How many steps does a keeper climb in a year to light the Pellmore lighthouse every evening?';
const correctedMention = /^Corrected:/;

test('the reveal of a question never corrected has no corrected mention', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText(wording)).toBeVisible();

  await page.keyboard.type('76650');
  await page.getByRole('button', { name: 'Send' }).click();

  await expect(page.getByText('True Answer: 76,650 steps')).toBeVisible();
  await expect(page.getByText(correctedMention)).toHaveCount(0);
});

test('the reveal of a corrected question says so', async ({ page }) => {
  // Correcting a sample question would change it for every other journey,
  // so the server's reveal is marked corrected on its way to the page; the
  // server tests cover the correction itself.
  await page.route('**/api/questions/*/estimates', async (route) => {
    const response = await route.fetch();
    const reveal = (await response.json()) as Record<string, unknown>;
    await route.fulfill({ response, json: { ...reveal, corrected: true } });
  });
  await page.goto('/');
  await expect(page.getByText(wording)).toBeVisible();

  await page.keyboard.type('76650');
  await page.getByRole('button', { name: 'Send' }).click();

  await expect(page.getByText('True Answer: 76,650 steps')).toBeVisible();
  await expect(page.getByText(correctedMention)).toBeVisible();
});
