import { expect, test, type Page } from '@playwright/test';

// The sample Daily Set the local server schedules on every date, in order,
// from samples/questions/.
const dailySet = [
  {
    wording:
      'How many steps does a keeper climb in a year to light the Pellmore lighthouse every evening?',
    unit: 'steps',
    trueAnswer: 'True Answer: 76,650 steps',
  },
  {
    wording:
      'How many buttons does the Marrowdale uniform factory sew in a week?',
    unit: 'buttons',
    trueAnswer: 'True Answer: 1,260,000 buttons',
  },
  {
    wording:
      'How many passengers does the Quillon island ferry carry in a year?',
    unit: 'passengers',
    trueAnswer: 'True Answer: 438,000 passengers',
  },
] as const;

const completed = "You have played today's Daily Set";

async function answer(page: Page, index: 0 | 1 | 2, estimate: string) {
  const question = dailySet[index];
  await expect(page.getByText(question.wording)).toBeVisible();
  await expect(page.getByText(`Question ${index + 1} of 3`)).toBeVisible();
  await expect(
    page.getByRole('status', { name: 'Your Estimate' }),
  ).toContainText(question.unit);
  await page.keyboard.type(estimate);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText(question.trueAnswer)).toBeVisible();
}

test('a Player plays the three questions in order, then sees the Daily Set completed on every later visit that day', async ({
  page,
}) => {
  await page.goto('/');

  await answer(page, 0, '100000');
  await page.getByRole('button', { name: 'Next question' }).click();
  await answer(page, 1, '1000000');
  await page.getByRole('button', { name: 'Next question' }).click();
  await answer(page, 2, '500000');

  await expect(page.getByText(completed)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send' })).toHaveCount(0);
  await expectDailyScore(page);

  await page.goto('/');

  await expect(page.getByText(completed)).toBeVisible();
  for (const question of dailySet) {
    await expect(page.getByText(question.trueAnswer)).toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'Send' })).toHaveCount(0);
  await expectDailyScore(page);
});

// Estimates 100,000, 1,000,000 and 500,000 miss by about 1.30×, 1.26× and
// 1.14×, whose geometric mean is about 1.23×.
async function expectDailyScore(page: Page) {
  const score = page.getByRole('region', { name: 'Daily Score' });
  await expect(score.getByText('Daily Score: 1.2×')).toBeVisible();
  await expect(score.getByRole('listitem')).toHaveText([
    'Question 1: 1.3× too high',
    'Question 2: 1.3× too low',
    'Question 3: 1.1× too high',
  ]);
}

test('reloading mid-set resumes at the first unanswered question', async ({
  page,
}) => {
  await page.goto('/');
  await answer(page, 0, '100000');

  await page.reload();

  await expect(page.getByText(dailySet[1].wording)).toBeVisible();
  await expect(page.getByText('Question 2 of 3')).toBeVisible();
  await expect(page.getByText(dailySet[0].wording)).toHaveCount(0);
  await expect(page.getByText(dailySet[1].trueAnswer)).toHaveCount(0);
});

test('a Player reopens an answered reveal during the Daily Set, also after a reload', async ({
  page,
}) => {
  const send = page.getByRole('button', { name: 'Send' });
  await page.goto('/');
  await answer(page, 0, '100000');
  await page.getByRole('button', { name: 'Next question' }).click();
  await expect(page.getByText(dailySet[1].wording)).toBeVisible();

  await page.getByRole('button', { name: 'Reopen question 1' }).click();

  await expect(page.getByText(dailySet[0].trueAnswer)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Breakdown' })).toBeVisible();
  await expect(send).toHaveCount(0);

  await page.getByRole('button', { name: 'Next question' }).click();
  await answer(page, 1, '1000000');
  await page.reload();
  await expect(page.getByText('Question 3 of 3')).toBeVisible();
  await expect(send).toHaveCount(1);

  await page.getByRole('button', { name: 'Reopen question 2' }).click();

  await expect(page.getByText(dailySet[1].trueAnswer)).toBeVisible();
  await expect(send).toHaveCount(0);

  await page.getByRole('button', { name: 'Reopen question 1' }).click();
  await expect(page.getByText(dailySet[0].trueAnswer)).toBeVisible();
  await page.getByRole('button', { name: 'Next question' }).click();
  await answer(page, 2, '500000');
  await expect(page.getByText(completed)).toBeVisible();
});

test.describe('across local midnight', () => {
  test.use({ timezoneId: 'UTC' });

  test('the next visit after local midnight shows the new Daily Set', async ({
    page,
  }) => {
    // Pick two consecutive dates that are both today somewhere on Earth
    // right now, so that the real server serves both.
    const lateEvening = new Date(Date.now() - 12 * 60 * 60 * 1000);
    const day = lateEvening.toISOString().slice(0, 10);
    await page.clock.setFixedTime(new Date(`${day}T23:58:00Z`));

    await page.goto('/');
    await answer(page, 0, '100000');
    await page.getByRole('button', { name: 'Next question' }).click();
    await answer(page, 1, '1000000');
    await page.getByRole('button', { name: 'Next question' }).click();
    await answer(page, 2, '500000');
    await expect(page.getByText(completed)).toBeVisible();

    await page.clock.setFixedTime(new Date(`${day}T23:59:59Z`));
    await page.goto('/');
    await expect(page.getByText(completed)).toBeVisible();

    await page.clock.setFixedTime(
      new Date(new Date(`${day}T00:00:30Z`).getTime() + 24 * 60 * 60 * 1000),
    );
    await page.goto('/');

    await expect(page.getByText(dailySet[0].wording)).toBeVisible();
    await expect(page.getByText('Question 1 of 3')).toBeVisible();
    await expect(page.getByText(completed)).toHaveCount(0);
  });
});
