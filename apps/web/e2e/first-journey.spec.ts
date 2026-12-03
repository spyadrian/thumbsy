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

  await page.getByLabel('Your Estimate, in steps').fill('153300');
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

  await page.getByLabel('Your Estimate, in steps').fill('50000');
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

test('an Estimate that is not an integer of at least 1 cannot be sent', async ({
  page,
}) => {
  await page.goto('/');
  const estimate = page.getByLabel('Your Estimate, in steps');
  const send = page.getByRole('button', { name: 'Send' });

  await expect(send).toBeDisabled();
  for (const text of ['0', '1.5', '-4', 'abc', '007']) {
    await estimate.fill(text);
    await expect(send).toBeDisabled();
  }

  await estimate.fill('76,650');
  await expect(send).toBeEnabled();
});

test('a second Estimate for the same question, from another tab, is refused', async ({
  context,
}) => {
  const first = await context.newPage();
  const second = await context.newPage();
  await first.goto('/');
  await second.goto('/');

  await first.getByLabel('Your Estimate, in steps').fill('1000');
  await first.getByRole('button', { name: 'Send' }).click();
  await expect(first.getByText('True Answer: 76,650 steps')).toBeVisible();

  await second.getByLabel('Your Estimate, in steps').fill('76650');
  await second.getByRole('button', { name: 'Send' }).click();

  await expect(
    second.getByText('You have already sent an Estimate for this question.'),
  ).toBeVisible();
  await expect(second.getByText('True Answer: 76,650 steps')).toHaveCount(0);
});
