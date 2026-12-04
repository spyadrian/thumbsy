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

test('the reveal shows the Source, the Distribution and the Breakdown, in that order', async ({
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
  // Below 20 Estimates a message replaces the bars; the server tests cover
  // both sides of that threshold.
  await expect(
    page.getByText(
      /^(You're among the first today\.|Closer than \d+% of players)$/,
    ),
  ).toBeVisible();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([
    'Miss Factor',
    'True Answer',
    'Distribution',
    'Breakdown',
  ]);
});

test('a second Estimate for the same question, from another tab, is refused', async ({
  context,
}) => {
  const first = await context.newPage();
  const second = await context.newPage();
  await first.goto('/');
  await second.goto('/');

  await first.keyboard.type('1000');
  await first.getByRole('button', { name: 'Send' }).click();
  await expect(first.getByText('True Answer: 76,650 steps')).toBeVisible();

  await second.keyboard.type('76650');
  await second.getByRole('button', { name: 'Send' }).click();

  await expect(
    second.getByText('You have already sent an Estimate for this question.'),
  ).toBeVisible();
  await expect(second.getByText('True Answer: 76,650 steps')).toHaveCount(0);
});
