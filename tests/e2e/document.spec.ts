import { expect, test } from '@playwright/test';
import { openStep } from './helpers';

test('the documentation shows the plan and becomes a PDF with one topic per page', async ({ page }) => {
  await page.goto('./');
  await page.locator('input[type=file]').setInputFiles('examples/medium.json');
  await openStep(page, 'Documentation');
  await expect(page.getByRole('heading', { name: 'Demo Medium' })).toBeVisible();
  await expect(page.getByRole('img', { name: /Network diagram/ })).toContainText('RT-HQ-01');
  await expect(page.getByRole('row', { name: /^GUEST Guests 30 10\.10\.30\.0\/24 10\.10\.30\.1 / })).toBeVisible();
  await expect(page.getByRole('list', { name: 'SW-HQ-03' })).toContainText('Fa0/1–4SERVER4 ports');

  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(4);

  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('button', { name: 'Save as PDF' })).toBeHidden();
  await expect(page.getByRole('navigation')).toBeHidden();
  await expect(page.getByRole('img', { name: /Network diagram/ })).toBeVisible();
});

test('the button opens the print window and suggests a file name', async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => {
      window.dispatchEvent(new Event('beforeprint'));
      document.documentElement.dataset.printed = document.title;
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  await page.goto('./');
  await openStep(page, 'Documentation');
  await page.getByRole('button', { name: 'Save as PDF' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-printed', 'my-network-network-documentation');
  await expect(page).toHaveTitle('Plan2Config');
});

test('a plan with errors has no documentation', async ({ page }) => {
  await page.goto('./');
  await openStep(page, 'Zones');
  const cables = page.getByRole('listitem', { name: 'OFFICE' }).getByLabel('Cable connections');
  await cables.fill('40');
  await cables.press('Enter');
  await openStep(page, 'Documentation');
  await expect(page.getByText('The plan still contains errors.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save as PDF' })).toHaveCount(0);
});
