import { expect, test, type Page } from '@playwright/test';

const hour = 60 * 60 * 1000;
const completed = "You have played today's Daily Set";

/** Plays the three sample questions of the Daily Set shown. */
async function playDailySet(page: Page) {
  for (const index of [1, 2, 3]) {
    if (index > 1) {
      await page.getByRole('button', { name: 'Next question' }).click();
    }
    await expect(page.getByText(`Question ${index} of 3`)).toBeVisible();
    await page.keyboard.type('100000');
    await page.getByRole('button', { name: 'Send' }).click();
  }
  await expect(page.getByText(completed)).toBeVisible();
}

test.use({ timezoneId: 'UTC' });

// A date such that it and the next one are both today somewhere on Earth
// right now, so that the real server serves both.
function playableDay() {
  return new Date(Date.now() - 12 * hour).toISOString().slice(0, 10);
}

function at(day: string, time: string, plusDays = 0) {
  return new Date(Date.parse(`${day}T${time}Z`) + plusDays * 24 * hour);
}

test('completing the Daily Set on consecutive dates grows the Streak, kept on the device', async ({
  page,
}) => {
  const day = playableDay();
  await page.clock.setFixedTime(at(day, '23:50:00'));
  await page.goto('/');
  await playDailySet(page);
  await expect(page.getByText('Streak: 1 day in a row')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Streak: 1 day in a row')).toBeVisible();

  await page.clock.setFixedTime(at(day, '00:00:30', 1));
  await page.goto('/');
  await playDailySet(page);
  await expect(page.getByText('Streak: 2 days in a row')).toBeVisible();
});

test('a missed date resets the Streak', async ({ page }) => {
  const day = playableDay();
  await page.clock.setFixedTime(at(day, '12:00:00'));
  await page.goto('/');
  const twoDaysAgo = at(day, '00:00:00', -2).toISOString().slice(0, 10);
  await page.evaluate((lastDate) => {
    localStorage.setItem(
      'thumbsy.streak',
      JSON.stringify({ length: 5, lastDate }),
    );
  }, twoDaysAgo);
  await page.reload();

  await playDailySet(page);
  await expect(page.getByText('Streak: 1 day in a row')).toBeVisible();
});
