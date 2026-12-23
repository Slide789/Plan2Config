import { expect, test } from '@playwright/test';
import { openStep } from './helpers';

const STEPS = [
  'Project',
  'Zones',
  'Internet',
  'Devices',
  'Access',
  'Ports and links',
  'Extra functions',
  'Sites',
  'Network diagram',
  'Configurations',
  'Check',
  'Test',
];

test('loads nothing from other servers and does not break its security policy', async ({ page, baseURL }) => {
  const foreign: string[] = [];
  const problems: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(new URL(baseURL!).origin)) foreign.push(request.url());
  });
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto('./');
  for (const step of STEPS) await openStep(page, step);
  expect(foreign).toEqual([]);
  expect(problems).toEqual([]);
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);
});

test('no step is wider than the screen', async ({ page }) => {
  await page.goto('./');
  await openStep(page, 'Extra functions');
  for (const box of await page.getByRole('main').getByRole('checkbox').all()) await box.check();
  await openStep(page, 'Sites');
  await page.getByRole('button', { name: 'Add site' }).click();
  for (const step of STEPS) {
    await openStep(page, step);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, step).toBeLessThanOrEqual(0);
  }
});
