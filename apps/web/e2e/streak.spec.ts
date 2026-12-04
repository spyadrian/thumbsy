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
  // A Streak of 2, played for real on the two dates the server serves.
  const day = playableDay();
  await page.clock.setFixedTime(at(day, '23:50:00'));
  await page.goto('/');
  await playDailySet(page);
  await page.clock.setFixedTime(at(day, '00:00:30', 1));
  await page.goto('/');
  await playDailySet(page);
  await expect(page.getByText('Streak: 2 days in a row')).toBeVisible();

  // Two dates later, after a missed one. The real server does not serve that
  // date yet, so its Daily Set is the one just played, completed, redated.
  const nextDay = dateOf(at(day, '00:00:00', 1));
  const twoDaysLater = dateOf(at(day, '00:00:00', 3));
  await page.route(`**/api/daily-sets/${twoDaysLater}?*`, async (route) => {
    const response = await route.fetch({
      url: route.request().url().replace(twoDaysLater, nextDay),
    });
    const dailySet = (await response.json()) as { date: string };
    await route.fulfill({
      response,
      json: { ...dailySet, date: twoDaysLater },
    });
  });
  await page.clock.setFixedTime(at(day, '12:00:00', 3));
  await page.goto('/');

  await expect(page.getByText(completed)).toBeVisible();
  await expect(page.getByText('Streak: 1 day in a row')).toBeVisible();
});

function dateOf(instant: Date) {
  return instant.toISOString().slice(0, 10);
}
