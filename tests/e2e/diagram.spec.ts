import { expect, test } from '@playwright/test';
import { openStep } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await openStep(page, 'Network diagram');
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
});

const device = (page: import('@playwright/test').Page, id: string) => page.locator(`.react-flow__node[data-id="${id}"]`);

test('a new switch appears connected and can be renamed and removed', async ({ page }) => {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.locator('.react-flow__edge')).toHaveCount(3);
  await device(page, 'sw2').click();
  await page.getByLabel('Name', { exact: true }).fill('SW-ROOF');
  await page.getByLabel('Name', { exact: true }).press('Enter');
  await expect(device(page, 'sw2')).toContainText('SW-ROOF');
  await page.getByRole('button', { name: 'Remove SW-ROOF' }).click();
  await expect(device(page, 'sw2')).toHaveCount(0);
});

test('the whole network is visible with a margin', async ({ page }) => {
  const frame = (await page.locator('.diagram').boundingBox())!;
  for (const node of await page.locator('.react-flow__node').all()) {
    const box = (await node.boundingBox())!;
    expect(box.y).toBeGreaterThan(frame.y + 10);
    expect(box.y + box.height).toBeLessThan(frame.y + frame.height - 10);
  }
});

test('links can be removed and drawn again', async ({ page }) => {
  await page.locator('.react-flow__edge[data-id="link-0"] .react-flow__edge-textbg').click();
  await page.getByRole('button', { name: 'Remove cable' }).click();
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  await expect(page.getByText('SW-HQ-01 has no connection to the router.')).toBeVisible();

  await device(page, 'rt1').locator('.source').dragTo(device(page, 'sw1').locator('.target'));
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
  await expect(page.getByText('has no connection to the router')).toHaveCount(0);
});

test('bundled cables are one line and are removed together', async ({ page }) => {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await openStep(page, 'Extra functions');
  await page.getByRole('checkbox', { name: 'EtherChannel' }).check();
  await page.getByRole('checkbox', { name: 'Spanning tree' }).check();
  await expect(page.getByText('2 × 100 Mbit/s')).toBeVisible();
  await openStep(page, 'Network diagram');
  await expect(page.locator('.react-flow__edge')).toHaveCount(3);
  await page.locator('.react-flow__edge[data-id="link-1"] .react-flow__edge-textbg').click();
  await page.getByRole('button', { name: 'Remove cable' }).click();
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
});

test('a device stays where it was dragged', async ({ page }) => {
  const before = (await device(page, 'sw1').boundingBox())!;
  await page.mouse.move(before.x + 20, before.y + 25);
  await page.mouse.down();
  await page.mouse.move(before.x + 120, before.y + 65, { steps: 5 });
  await page.mouse.up();
  const offset = async () => {
    const [router, moved] = [await device(page, 'rt1').boundingBox(), await device(page, 'sw1').boundingBox()];
    return moved!.x + moved!.width / 2 - (router!.x + router!.width / 2);
  };
  await expect.poll(offset).toBeGreaterThan(60);
  await openStep(page, 'Check');
  await openStep(page, 'Network diagram');
  await expect.poll(offset).toBeGreaterThan(60);
  await page.getByRole('button', { name: 'Arrange automatically' }).click();
  await expect.poll(offset).toBeCloseTo(0, 0);
});
