import { expect, test, type Page } from '@playwright/test';

// The first sample question, from samples/questions/lighthouse-steps.json.
const unit = 'steps';

function estimate(page: Page) {
  return page.getByRole('status', { name: 'Your Estimate' });
}

/** Opens today's Daily Set and waits for its first question to load. */
async function openFirstQuestion(page: Page) {
  await page.goto('/');
  await expect(estimate(page)).toContainText(unit);
}

function key(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true });
}

test('a Player types an Estimate with the mouse, grouped as they type', async ({
  page,
}) => {
  await openFirstQuestion(page);

  for (const digit of '32000000000') await key(page, digit).click();
  await expect(estimate(page)).toHaveText(`32,000,000,000 ${unit}`);

  await key(page, 'Delete').click();
  await expect(estimate(page)).toHaveText(`3,200,000,000 ${unit}`);

  await expect(key(page, '.')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: /thousand|million|billion/i }),
  ).toHaveCount(0);
});

test('zero, a leading zero and an empty Estimate cannot be sent', async ({
  page,
}) => {
  await openFirstQuestion(page);
  const send = key(page, 'Send');

  await expect(send).toBeDisabled();
  await key(page, '0').click();
  await key(page, '0').click();
  await expect(send).toBeDisabled();

  await key(page, '7').click();
  await key(page, '0').click();
  await expect(estimate(page)).toHaveText(`70 ${unit}`);
  await expect(send).toBeEnabled();

  await key(page, 'Delete').click();
  await key(page, 'Delete').click();
  await expect(send).toBeDisabled();
});

test('the Estimate stops growing at 15 digits', async ({ page }) => {
  await openFirstQuestion(page);
  for (let i = 0; i < 16; i++) await key(page, '9').click();
  await expect(estimate(page)).toHaveText(`999,999,999,999,999 ${unit}`);
});

test('a Player types and sends an Estimate with a physical keyboard', async ({
  page,
}) => {
  await openFirstQuestion(page);

  await page.keyboard.type('1533000');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('x.,');
  await expect(estimate(page)).toHaveText(`153,300 ${unit}`);

  await page.keyboard.press('Enter');
  await expect(page.getByText('2× too high')).toBeVisible();
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true });

  test('a Player taps an Estimate and sends it', async ({ page }) => {
    await openFirstQuestion(page);

    for (const digit of '153300') await key(page, digit).tap();
    await expect(estimate(page)).toHaveText(`153,300 ${unit}`);

    await key(page, 'Send').tap();
    await expect(page.getByText('2× too high')).toBeVisible();
  });
});
