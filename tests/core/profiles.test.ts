import { describe, expect, test } from 'vitest';
import { generateConfigs } from '../../src/core/generate';
import { siteOf } from '../../src/core/model';
import { connectDevices, proposeProject, setDoubleLinks } from '../../src/core/planner';
import { portsOf, PROFILES } from '../../src/core/profiles';
import { checkConfigs, checkPlan, readDevice } from '../../src/core/verify';
import { readFixture } from '../fixtures';
import { NETWORK_INPUTS } from '../fixtures/networks';

const routers = PROFILES.filter(({ kind }) => kind === 'router');
const switches = PROFILES.filter(({ kind }) => kind === 'switch');
const pairs = routers.flatMap((router) => switches.map((model) => [router.id, model.id] as const));

const planWith = (router: string, model: string, switchCount = 4) =>
  proposeProject({ ...NETWORK_INPUTS.small, devices: { [router]: 1, [model]: switchCount } });

describe('every device model', () => {
  test('ids are unique', () => {
    expect(new Set(PROFILES.map(({ id }) => id)).size).toBe(PROFILES.length);
  });

  test.each(pairs)('%s with four %s gives a plan and configurations without findings', (router, model) => {
    const project = planWith(router, model);
    expect(checkPlan(project)).toEqual([]);
    const states = Object.fromEntries(
      generateConfigs(project).map(({ device, text }) => [device.id, readDevice(text)]),
    );
    expect(checkConfigs(project, states)).toEqual([]);
  });

  test.each(switches.map(({ id }) => id))('%s works with all optional functions', (model) => {
    const project = planWith('isr-4331', model, 6);
    const site = setDoubleLinks(
      { ...siteOf(project), portSecurity: true, dhcpSnooping: true, spanningTree: true },
      true,
    );
    const changed = { ...project, sites: [site] };
    expect(site.links.some(({ bundle }) => bundle !== undefined)).toBe(true);
    expect(checkPlan(changed)).toEqual([]);
    const states = Object.fromEntries(
      generateConfigs(changed).map(({ device, text }) => [device.id, readDevice(text)]),
    );
    expect(checkConfigs(changed, states)).toEqual([]);
  });

  test.each(routers.map(({ id }) => id))('%s has two built-in ports: provider and own network', (id) => {
    const profile = routers.find((candidate) => candidate.id === id)!;
    expect(portsOf(profile).filter((port) => !port.requiresModule).length).toBeGreaterThanOrEqual(2);
  });
});

test('a new link uses a built-in router port before an empty slot', () => {
  const site = siteOf(planWith('isr-4331', 'c2960-24tt', 1));
  site.links = [];
  site.wan.port = 'GigabitEthernet0/0/1';
  expect(connectDevices(site, 'rt1', 'sw1')?.a.port).toBe('GigabitEthernet0/0/0');
});

test('docs/DEVICES.md names the source of every model', () => {
  const [confirmed = '', researched = ''] = readFixture('../../docs/DEVICES.md').split('## Researched');
  for (const { id, portsConfirmed } of PROFILES) {
    expect(portsConfirmed ? confirmed : researched).toContain(`| \`${id}\` |`);
  }
});
