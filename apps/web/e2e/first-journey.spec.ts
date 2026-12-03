import { expect, test } from '@playwright/test';

// The first sample question, from samples/questions/lighthouse-steps.json.
const wording =
  'How many steps does a keeper climb in a year to light the Pellmore lighthouse every evening?';

test('a Player sends an Estimate and sees their Miss Factor and the True Answer', async ({
  page,
}) => {
  await page.goto('/');

  await expect(page.getByText(wording)).toBeVisible();
  await expect(page.getByText('76,650')).toHaveCount(0);

  await page.keyboard.type('153300');
  await page.getByRole('button', { name: 'Send' }).click();

  await expect(page.getByText('2× too high')).toBeVisible();
  await expect(page.getByText('True Answer: 76,650 steps')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send' })).toHaveCount(0);
});

test('the reveal shows the Source, a place for the Distribution and the Breakdown, in that order', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText(wording)).toBeVisible();
  await expect(
    page.getByText('Steps from the door to the lamp room'),
  ).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Pellmore/ })).toHaveCount(0);

  await page.keyboard.type('50000');
  await page.getByRole('button', { name: 'Send' }).click();

  await expect(page.getByText('1.5× too low')).toBeVisible();
  await expect(
    page.getByRole('link', { name: /Pellmore Lighthouse Trust/ }),
  ).toHaveAttribute(
    'href',
    'https://example.org/pellmore-lighthouse/keepers-handbook',
  );
  await expect(
    page.getByText('Steps from the door to the lamp room'),
  ).toBeVisible();
  await expect(page.getByText('105 × 2 × 365 = 76,650 steps')).toBeVisible();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([
    'Miss Factor',
    'True Answer',
    'Distribution',
    'Breakdown',
  ]);
});

test('a second Estimate for the same question is refused', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.type('1000');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('True Answer: 76,650 steps')).toBeVisible();

  // Restoring answered questions on reload comes with ticket 04.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Send' })).toBeVisible();
  await page.keyboard.type('76650');
  await page.getByRole('button', { name: 'Send' }).click();

  await expect(
    page.getByText('You have already sent an Estimate for this question.'),
  ).toBeVisible();
  await expect(page.getByText('True Answer: 76,650 steps')).toHaveCount(0);
});
