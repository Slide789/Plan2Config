import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { openStep } from './helpers';

async function download(page: Page, button: string) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button }).click()]);
  return { name: file.suggestedFilename(), text: await readFile(await file.path(), 'utf8') };
}

test('configurations can be downloaded', async ({ page }) => {
  await page.goto('./');
  await openStep(page, 'Configurations');
  const single = await download(page, 'Download configuration');
  expect(single.name).toBe('RT-HQ-01.txt');
  expect(single.text).toMatch(/^hostname RT-HQ-01\n[\s\S]*\nend\n$/);
  const all = await download(page, 'Download all');
  expect(all.name).toBe('my-network-configs.txt');
  expect(all.text).toContain('! ===== SW-HQ-01 =====\nhostname SW-HQ-01');
});

test('a project can be saved and opened again', async ({ page }) => {
  await page.goto('./');
  await page.getByLabel('Project name').fill('Branch office');
  await page.getByLabel('Project name').blur();
  const saved = await download(page, 'Save project');
  expect(saved.name).toBe('branch-office.json');
  expect(saved.text).not.toMatch(/hostname RT|switchport/);

  await page.reload();
  await expect(page.getByLabel('Project name')).toHaveValue('My network');
  await page.locator('input[type=file]').setInputFiles({
    name: saved.name,
    mimeType: 'application/json',
    buffer: Buffer.from(saved.text),
  });
  await expect(page.getByLabel('Project name')).toHaveValue('Branch office');
});

test('a wrong file is rejected and the plan stays', async ({ page }) => {
  await page.goto('./');
  await page.locator('input[type=file]').setInputFiles({
    name: 'x.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"schemaVersion":1}'),
  });
  await expect(page.getByRole('alert')).toContainText('contains values that do not fit');
  await expect(page.getByLabel('Project name')).toHaveValue('My network');
});

test('language and explanations can be switched', async ({ page }) => {
  await page.goto('./');
  await openStep(page, 'Configurations');
  await expect(page.getByRole('heading', { name: 'Address translation (NAT)' })).toBeVisible();
  await page.getByLabel('Language').selectOption('de');
  await expect(page.getByRole('heading', { name: 'Adressübersetzung (NAT)' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  // Configurations stay English.
  await expect(page.getByRole('region', { name: 'RT-HQ-01' })).toContainText('description Trunk to SW-HQ-01');
  await page.getByLabel('Erklärungen anzeigen').uncheck();
  await expect(page.getByRole('heading', { name: 'Adressübersetzung (NAT)' })).toHaveCount(0);
});
