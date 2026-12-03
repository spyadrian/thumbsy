import { expect, test } from '@playwright/test';

test('the placeholder page shows what the server read from MariaDB', async ({
  page,
}) => {
  await page.goto('/');

  await expect(
    page.getByText(/^MariaDB \S*MariaDB\S* has been up for [\d,]+ seconds\.$/),
  ).toBeVisible();
});
