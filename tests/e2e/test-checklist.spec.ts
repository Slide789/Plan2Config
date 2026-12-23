import { expect, test } from '@playwright/test';
import { openStep } from './helpers';

test('tests are listed per computer and results are kept', async ({ page }) => {
  await page.goto('./');
  await openStep(page, 'Test');
  await expect(page.getByRole('listitem', { name: 'PC in OFFICE' })).toContainText('FastEthernet0/1');

  await page.getByRole('button', { name: 'GUEST 0 of' }).click();
  const guest = page.getByRole('list', { name: 'PC in GUEST' });
  const toOffice = guest.getByRole('listitem').filter({ hasText: 'ping 10.10.10.51' });
  await expect(toOffice).toContainText('must be blocked');
  await toOffice.getByRole('button', { name: 'Different' }).click();
  await expect(toOffice).toContainText('The block is missing');
  await expect(page.getByRole('status')).toContainText('1 different');

  // Going to another step and back keeps the result.
  await openStep(page, 'Configurations');
  await openStep(page, 'Test');
  await expect(page.getByRole('button', { name: 'GUEST 1 of' })).toBeVisible();

  // Once the plan allows the connection, the old result no longer counts.
  await openStep(page, 'Access');
  const access = page.getByRole('group', { name: 'Devices in GUEST may access:' });
  await access.getByRole('checkbox', { name: 'OFFICE blocked' }).click();
  await openStep(page, 'Test');
  await page.getByRole('button', { name: 'GUEST 0 of' }).click();
  await expect(toOffice).toContainText('must work');
});

test('a real DHCP address changes the commands', async ({ page }) => {
  await page.goto('./');
  await openStep(page, 'Test');
  const office = page.getByRole('listitem', { name: 'PC in OFFICE' });
  const address = office.getByLabel('Address the PC gets');
  await address.fill('169.254.3.7');
  await address.press('Enter');
  await expect(office.getByRole('alert')).toContainText('did not get an address');
  await address.fill('10.10.10.77');
  await address.press('Enter');
  await page.getByRole('button', { name: 'GUEST 0 of' }).click();
  await expect(page.getByText('ping 10.10.10.77')).toBeVisible();
});

test('finishing all tests shows a clear result', async ({ page }) => {
  await page.goto('./');
  await openStep(page, 'Test');
  for (const zone of ['OFFICE', 'GUEST', 'MGMT']) {
    await page.getByRole('button', { name: `${zone} 0 of` }).click();
    for (const button of await page.getByRole('button', { name: 'As expected' }).all()) await button.click();
  }
  await expect(page.getByText('Your network behaves as planned.')).toBeVisible();
});
