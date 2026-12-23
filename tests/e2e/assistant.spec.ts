import { expect, test } from '@playwright/test';
import { openStep } from './helpers';

test('leads from the start to a configuration with the suggested values', async ({ page }) => {
  await page.goto('./');
  for (const step of ['Zones', 'Internet', 'Devices', 'Access', 'Ports and links', 'Extra functions', 'Sites', 'Network diagram', 'Configurations']) {
    await page.getByRole('button', { name: `Next: ${step}`, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: step })).toBeFocused();
  }
  await expect(page.getByRole('region', { name: 'RT-HQ-01' })).toContainText('hostname RT-HQ-01');
  await page.getByRole('button', { name: 'SW-HQ-01' }).click();
  await expect(page.getByRole('region', { name: 'SW-HQ-01' })).toContainText('switchport access vlan 10');
  await page.getByRole('button', { name: 'Next: Check' }).click();
  await expect(page.getByText('All checks passed.')).toHaveCount(2);
});

test('changes appear in the configuration', async ({ page }) => {
  await page.goto('./');
  await openStep(page, 'Zones');
  await page.getByRole('button', { name: 'Add zone' }).click();
  const zone = page.getByRole('listitem', { name: 'ZONE-1' });
  await zone.getByLabel('Name').fill('Büro 2');
  await zone.getByLabel('Name').press('Enter');

  await openStep(page, 'Internet');
  await page.getByRole('radio', { name: 'Fixed address' }).check();
  await page.getByLabel('Address of the router').fill('198.51.100.6/29');
  await page.getByLabel('Gateway of the provider').fill('198.51.100.1');

  await openStep(page, 'Devices');
  await page.getByRole('radio', { name: 'ISR 4321' }).check();
  await page.getByRole('button', { name: 'Add one Catalyst 3650-24PS' }).click();

  await openStep(page, 'Access');
  const access = page.getByRole('group', { name: 'Devices in BUERO-2 may access:' });
  await access.getByRole('checkbox', { name: 'OFFICE blocked' }).click();
  await expect(access.getByRole('checkbox', { name: 'OFFICE allowed' })).toBeChecked();

  await openStep(page, 'Configurations');
  await expect(page.getByRole('region', { name: 'RT-HQ-01' })).toContainText('ip address 198.51.100.6 255.255.255.248');
  await page.getByRole('button', { name: 'SW-HQ-02' }).click();
  const config = page.getByRole('region', { name: 'SW-HQ-02' });
  await expect(config).toContainText('ip routing');
  await expect(config).toContainText('permit ip 10.10.30.0 0.0.0.255 10.10.10.0 0.0.0.255');
});

test('SSH can be switched off', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByLabel('Domain name')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Remote access with SSH' }).uncheck();
  await expect(page.getByLabel('Domain name')).toBeHidden();

  await openStep(page, 'Configurations');
  await expect(page.getByRole('region', { name: 'RT-HQ-01' })).toContainText('transport input none');
  await expect(page.getByRole('heading', { name: 'Last step: passwords and saving' })).toBeVisible();
  await expect(page.getByText('crypto key generate rsa')).toHaveCount(0);
  await openStep(page, 'Check');
  await expect(page.getByText('All checks passed.')).toHaveCount(2);
});

test('protection of the ports can be switched on and adjusted', async ({ page }) => {
  await page.goto('./');
  await openStep(page, 'Extra functions');
  await page.getByRole('checkbox', { name: 'Port security' }).check();
  await page.getByRole('checkbox', { name: 'DHCP snooping' }).check();
  await page.getByLabel('Devices per port in GUEST').fill('3');
  await page.getByLabel('Devices per port in GUEST').press('Enter');
  await expect(page.getByText('GUEST has 30 devices')).toBeVisible();

  await openStep(page, 'Configurations');
  await page.getByRole('button', { name: 'SW-HQ-01' }).click();
  const config = page.getByRole('region', { name: 'SW-HQ-01' });
  await expect(config).toContainText('switchport port-security maximum 3');
  await expect(config).toContainText('ip dhcp snooping vlan 10,20,99');
  await openStep(page, 'Check');
  await expect(page.getByText('All checks passed.')).toHaveCount(1);
});

test('a second site can be added, edited and connected', async ({ page }) => {
  await page.goto('./');
  await openStep(page, 'Devices');
  await page.getByRole('radio', { name: 'ISR 2911' }).check();
  await openStep(page, 'Sites');
  await page.getByRole('button', { name: 'Add site' }).click();
  await expect(page.getByRole('list', { name: 'Connections' })).toContainText('RT-BR1-01');
  await page.getByRole('button', { name: 'Edit Branch 1' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Zones' })).toBeFocused();
  await page.getByRole('listitem', { name: 'OFFICE' }).getByLabel('Name').fill('SHOP');
  await page.getByRole('listitem', { name: 'OFFICE' }).getByLabel('Name').press('Enter');

  await openStep(page, 'Access');
  const remote = page.getByRole('group', { name: 'Devices in SHOP may access:' }).getByRole('group', { name: 'HQ' });
  await remote.getByRole('checkbox', { name: 'GUEST blocked' }).click();
  await expect(remote.getByRole('checkbox', { name: 'GUEST allowed' })).toBeChecked();
  await openStep(page, 'Network diagram');
  await expect(page.locator('.diagram-site')).toContainText('RT-HQ-01');

  await openStep(page, 'Configurations');
  const config = page.getByRole('region', { name: 'RT-BR1-01' });
  await expect(config).toContainText('router ospf 1');
  await expect(config).toContainText('permit ip 10.20.10.0 0.0.0.255 10.10.20.0 0.0.0.255');
  await openStep(page, 'Check');
  await expect(page.getByText('All checks passed.')).toHaveCount(2);

  await openStep(page, 'Sites');
  await page.getByRole('button', { name: 'Remove Branch 1' }).click();
  await expect(page.getByText('Your network has one site.')).toBeVisible();
});

test('two sites with small routers are connected by a VPN', async ({ page }) => {
  await page.goto('./');
  await openStep(page, 'Sites');
  await page.getByRole('button', { name: 'Add site' }).click();
  await expect(page.getByLabel('Connection to HQ')).toHaveValue('vpn');
  await expect(page.getByRole('list', { name: 'Connections' })).toContainText('203.0.113.6');

  await openStep(page, 'Configurations');
  await expect(page.getByText('license boot module c1900 technology-package securityk9')).toBeVisible();
  await expect(page.getByText('crypto isakmp key <VPN-KEY> address 203.0.113.6')).toBeVisible();
  await page.getByRole('button', { name: 'SW-HQ-01' }).click();
  await expect(page.getByText('crypto isakmp key <VPN-KEY>')).toHaveCount(0);
  await openStep(page, 'Check');
  await expect(page.getByText('All checks passed.')).toHaveCount(2);

  await openStep(page, 'Sites');
  await page.getByLabel('Connection to HQ').selectOption('none');
  await expect(page.getByRole('list', { name: 'Connections' })).toHaveCount(0);
});

test('invalid input and errors in the plan are explained', async ({ page }) => {
  await page.goto('./');
  await page.getByLabel('Private address range').fill('8.8.0.0/16');
  await page.getByLabel('Private address range').blur();
  await expect(page.getByRole('alert')).toContainText('Use a private range');

  await openStep(page, 'Zones');
  const office = page.getByRole('listitem', { name: 'OFFICE' });
  await office.getByLabel('Cable connections').fill('40');
  await office.getByLabel('Cable connections').press('Enter');
  await expect(page.getByRole('button', { name: 'Devices 1 to fix' })).toBeVisible();

  await openStep(page, 'Configurations');
  await expect(page.getByText('The plan still has errors.')).toBeVisible();
  await openStep(page, 'Check');
  await page.getByRole('button', { name: 'Go to the step "Devices"' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Devices' })).toBeFocused();
  await expect(page.getByText('44 cable connections are planned')).toBeVisible();
});

test('ports can be assigned by clicking', async ({ page }) => {
  await page.goto('./');
  await openStep(page, 'Ports and links');
  await page.getByRole('button', { name: 'GUEST 2 of 2' }).click();
  await page.getByRole('button', { name: 'FastEthernet0/20: Unused' }).click();
  await expect(page.getByRole('button', { name: 'FastEthernet0/20: GUEST' })).toBeVisible();
  await page.getByRole('button', { name: 'Reset ports to the suggestion' }).click();
  await expect(page.getByRole('button', { name: 'FastEthernet0/20: Unused' })).toBeVisible();
});

test('pasted output of a device is compared with the plan', async ({ page }) => {
  await page.goto('./');
  await openStep(page, 'Configurations');
  await page.getByRole('button', { name: 'SW-HQ-01' }).click();
  await page.getByLabel('Show explanations').uncheck();
  const text = await page.getByRole('region', { name: 'SW-HQ-01' }).locator('pre').innerText();

  await openStep(page, 'Check');
  await page.getByRole('button', { name: 'SW-HQ-01' }).click();
  await page.getByLabel('Output of "show running-config"').fill(text);
  await expect(page.getByText('All checks passed.')).toHaveCount(3);
  await page.getByLabel('Output of "show running-config"').fill(text.replace('input ssh', 'input telnet'));
  await expect(page.getByText('accepts more than SSH')).toBeVisible();
});
