import { describe, expect, test } from 'vitest';
import { generateConfigs, manualSteps } from '../../src/core/generate';
import { siteOf } from '../../src/core/model';
import { proposeProject, replan, setDeviceCount } from '../../src/core/planner';
import { exampleProject, readFixture, withSite } from '../fixtures';
import { network, NETWORK_INPUTS, NETWORK_NAMES } from '../fixtures/networks';

const configOf = (project: ReturnType<typeof exampleProject>, id: string) => {
  const config = generateConfigs(project).find(({ device }) => device.id === id);
  if (!config) throw new Error(`No configuration for ${id}`);
  return config.text;
};

describe.each(NETWORK_NAMES)('%s', (name) => {
  test.each(generateConfigs(network(name)).map(({ device, text }) => [device.hostname, text]))(
    '%s matches the reference',
    async (hostname, text) => {
      await expect(text).toMatchFileSnapshot(`../golden/${name}/${hostname}.cfg`);
    },
  );
});

test('the router configuration contains the reference from docs/PLAN.md', () => {
  const excerpt = /```text\n(interface GigabitEthernet0\/0\n[\s\S]*?)```/.exec(readFixture('../../docs/PLAN.md'))?.[1];
  const blocks = excerpt!.trim().split('\n!\n');
  expect(blocks.length).toBeGreaterThan(5);
  // "!" only separates blocks, so its position does not matter.
  const text = configOf(exampleProject(), 'rt1').replaceAll('\n!\n', '\n');
  for (const block of blocks) expect(text).toContain(`${block}\n`);
});

test('configurations are plain ASCII and contain no credentials', () => {
  for (const name of NETWORK_NAMES) {
    for (const { text } of generateConfigs(network(name))) {
      expect(text).toMatch(/^[\n\x20-\x7e]*$/);
      expect(text).not.toMatch(/^\s*(username|enable (secret|password)|password)/m);
    }
  }
});

test('a 3560 gets the encapsulation command before trunk mode', () => {
  const project = exampleProject();
  const text = configOf(withSite(project, setDeviceCount(siteOf(project), 'c3560-24ps', 1)), 'sw2');
  expect(text).toMatch(/ switchport trunk encapsulation dot1q\n switchport mode trunk/);
  expect(text).toContain('ip routing');
});

test('addresses behind the DHCP range and fixed addresses inside it are excluded', () => {
  const project = exampleProject((site) => {
    site.zones[0]!.dhcp = { enabled: true, start: '10.10.10.2', end: '10.10.10.200', dns: ['9.9.9.9', '1.1.1.1'] };
    site.zones[3]!.dhcp = { enabled: true, start: '10.10.99.10', end: '10.10.99.254', dns: ['9.9.9.9'] };
  });
  const text = configOf(project, 'rt1');
  expect(text).toContain('ip dhcp excluded-address 10.10.10.1\nip dhcp excluded-address 10.10.10.201 10.10.10.254\n');
  expect(text).toContain('ip dhcp excluded-address 10.10.99.11\n');
  expect(text).toContain(' dns-server 9.9.9.9 1.1.1.1');
});

test('without a management zone remote access is off', () => {
  const input = NETWORK_INPUTS.small;
  const project = proposeProject({ ...input, zones: input.zones.slice(0, 3), access: [] });
  const text = configOf(project, 'sw1');
  expect(text).toContain(' transport input none');
  expect(text).not.toContain('ip default-gateway');
});

test('with SSH switched off nothing of it is left in the configurations', () => {
  for (const name of NETWORK_NAMES) {
    const project = network(name);
    project.sites.forEach((site) => (site.ssh = false));
    for (const { text } of generateConfigs(project)) {
      expect(text).toContain('line vty 0 15\n login local\n transport input none\n');
      expect(text).not.toMatch(/ssh|domain-name|eq 22/i);
    }
  }
  expect(manualSteps(false).join('\n')).not.toMatch(/crypto|ssh/);
});

test('without internet access there is no NAT rule', () => {
  const project = exampleProject((site) => site.zones.forEach((zone) => (zone.internet = false)));
  expect(configOf(project, 'rt1')).not.toMatch(/ip nat inside|NAT-INSIDE/);
});

test('changed infrastructure VLANs are used on both sides', () => {
  const project = exampleProject();
  const site = siteOf(project);
  const changed = withSite(project, replan(site, { ...site, vlans: { native: 800, parking: 801 } }));
  expect(configOf(changed, 'rt1')).toContain('encapsulation dot1Q 800 native');
  expect(configOf(changed, 'sw1')).toContain('switchport trunk native vlan 800');
  expect(configOf(changed, 'sw1')).toContain('switchport access vlan 801');
});
