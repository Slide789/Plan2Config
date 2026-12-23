import { describe, expect, test } from 'vitest';
import { bundlesOf, loadProject, saveProject, siteOf, type Site } from '../../src/core/model';
import {
  addZone,
  assignPort,
  connectDevices,
  removeDevice,
  replan,
  resetToSuggestions,
  setDeviceCount,
  setDoubleLinks,
  suggestHostAddresses,
  suggestVlan,
} from '../../src/core/planner';
import { checkPlan } from '../../src/core/verify';
import { exampleProject } from '../fixtures';
import { network, NETWORK_NAMES } from '../fixtures/networks';

const subnets = (site: Site) => Object.fromEntries(site.zones.map((zone) => [zone.name, zone.subnet]));
const links = (site: Site) =>
  site.links.map(({ type, a, b }) => `${type} ${a.device} ${a.port} - ${b.device} ${b.port}`);
const edit = (site: Site, change: (site: Site) => void) => {
  const next = structuredClone(site);
  change(next);
  return replan(site, next);
};

describe('the three example networks', () => {
  test.each(NETWORK_NAMES)('%s is a valid project without findings', (name) => {
    const project = network(name);
    expect(loadProject(saveProject(project))).toEqual({ ok: true, project });
    expect(checkPlan(project)).toEqual([]);
  });

  test('small equals the example from the project plan', () => {
    expect(network('small')).toEqual(exampleProject());
  });

  test('medium chains the switches over their gigabit ports', () => {
    const site = siteOf(network('medium'));
    expect(links(site)).toEqual([
      'trunk rt1 GigabitEthernet0/1 - sw1 GigabitEthernet0/1',
      'trunk sw1 GigabitEthernet0/2 - sw2 GigabitEthernet0/1',
      'trunk sw2 GigabitEthernet0/2 - sw3 GigabitEthernet0/1',
    ]);
    expect(site.portAssignments.slice(0, 3)).toEqual([
      { device: 'sw1', prefix: 'FastEthernet0/', from: 1, to: 24, zone: 'office' },
      { device: 'sw2', prefix: 'FastEthernet0/', from: 1, to: 6, zone: 'office' },
      { device: 'sw2', prefix: 'FastEthernet0/', from: 7, to: 18, zone: 'tech' },
    ]);
  });

  test('large uses VLSM, a transit network and built-in ports of the 3650', () => {
    const site = siteOf(network('large'));
    expect(subnets(site)).toEqual({
      GUEST: '10.10.0.0/23',
      OFFICE: '10.10.2.0/24',
      SERVER: '10.10.3.0/27',
      MGMT: '10.10.3.32/28',
    });
    expect(site.transit).toEqual({
      subnet: '10.10.255.252/30',
      routerAddress: '10.10.255.253',
      switchAddress: '10.10.255.254',
    });
    expect(links(site)).toEqual([
      'routed rt1 GigabitEthernet0/0/1 - sw1 GigabitEthernet1/0/24',
      'trunk sw1 GigabitEthernet1/0/23 - sw2 GigabitEthernet0/1',
      'trunk sw1 GigabitEthernet1/0/22 - sw3 GigabitEthernet0/1',
    ]);
  });
});

describe('suggestions', () => {
  test('DHCP range is scaled down in small subnets', () => {
    expect(suggestHostAddresses('10.0.0.0/24')).toEqual({ gateway: '10.0.0.1', start: '10.0.0.51', end: '10.0.0.254' });
    expect(suggestHostAddresses('10.0.0.0/23')).toMatchObject({ start: '10.0.0.51', end: '10.0.1.254' });
    expect(suggestHostAddresses('10.0.0.0/26')).toMatchObject({ start: '10.0.0.13', end: '10.0.0.62' });
    expect(suggestHostAddresses('10.0.0.0/30')).toEqual({ gateway: '10.0.0.1', start: '10.0.0.2', end: '10.0.0.2' });
  });

  test('VLAN IDs grow in steps of ten and skip used ones', () => {
    const site = siteOf(exampleProject());
    expect(suggestVlan(site, 'user')).toBe(40);
    expect(suggestVlan(site, 'management')).toBe(40);
    expect(suggestVlan({ ...site, zones: [] }, 'management')).toBe(99);
  });

  test('large zones and high VLAN IDs leave the readable scheme with a hint', () => {
    const project = exampleProject();
    const site = edit(siteOf(project), (next) => {
      next.zones[1]!.vlan = 300;
      next.zones[2]!.hosts = 250;
    });
    expect(subnets(site)).toMatchObject({ OFFICE: '10.10.10.0/24', TECH: '10.10.2.0/27', GUEST: '10.10.0.0/23' });
    expect(checkPlan({ ...project, sites: [site] }).map(({ variant, severity }) => `${variant} ${severity}`)).toEqual([
      'notReadable hint',
      'notReadable hint',
    ]);
  });

  test('a range that is too small leads to a finding, not to a crash', () => {
    const project = exampleProject();
    const site = edit(siteOf(project), (next) => (next.addressing = { supernet: '192.168.1.0/28', mode: 'compact' }));
    expect(checkPlan({ ...project, sites: [site] }).some(({ code }) => code === 'P01')).toBe(true);
  });
});

describe('replan', () => {
  test('suggested values follow a change', () => {
    const site = edit(siteOf(exampleProject()), (next) => (next.zones[0]!.vlan = 50));
    expect(site.zones[0]).toMatchObject({ subnet: '10.10.50.0/24', gateway: '10.10.50.1', dhcp: { start: '10.10.50.51' } });
  });

  test('values set by hand stay', () => {
    const manual = edit(siteOf(exampleProject()), (next) => {
      next.zones[0]!.gateway = '10.10.10.254';
      next.devices[1]!.managementIp = '10.10.99.40';
      next.portAssignments[0]!.to = 4;
    });
    const site = addZone(manual, { name: 'LAB', role: 'user', hosts: 10, wiredPorts: 1 });
    expect(site.zones[0]!.gateway).toBe('10.10.10.254');
    expect(site.devices[1]!.managementIp).toBe('10.10.99.40');
    expect(site.portAssignments[0]!.to).toBe(4);
    expect(site.zones.at(-1)).toMatchObject({ id: 'lab', vlan: 40, subnet: '10.10.40.0/24' });
  });

  test('a layer 3 switch takes over routing and gets a transit network', () => {
    const site = setDeviceCount(siteOf(exampleProject()), 'c3560-24ps', 1);
    expect(site.devices.map(({ id, role }) => `${id} ${role}`)).toEqual(['rt1 gateway', 'sw2 core', 'sw1 access']);
    expect(site.transit).toBeDefined();
    const back = setDeviceCount(site, 'c3560-24ps', 0);
    expect(back).toEqual(siteOf(exampleProject()));
  });

  test('removing a zone removes its rules and ports', () => {
    const site = edit(siteOf(exampleProject()), (next) => next.zones.splice(1, 1));
    expect(site.access).toEqual([{ from: 'mgmt', to: 'office', mode: 'oneWay' }]);
    expect(site.portAssignments.some(({ zone }) => zone === 'tech')).toBe(false);
  });
});

describe('editing', () => {
  test('setDoubleLinks bundles cables of the same speed and can be undone', () => {
    const site = siteOf(network('medium'));
    const doubled = setDoubleLinks(site, true);
    expect(links(doubled).slice(1)).toEqual([
      'trunk sw1 FastEthernet0/24 - sw2 FastEthernet0/24',
      'trunk sw1 FastEthernet0/23 - sw2 FastEthernet0/23',
      'trunk sw2 GigabitEthernet0/1 - sw3 GigabitEthernet0/1',
      'trunk sw2 GigabitEthernet0/2 - sw3 GigabitEthernet0/2',
    ]);
    expect(doubled.links.map(({ bundle }) => bundle)).toEqual([undefined, 1, 1, 2, 2]);
    expect(bundlesOf(doubled, 'sw2').map(({ channel, peer }) => [channel, peer])).toEqual([[1, 'sw1'], [2, 'sw3']]);
    expect(setDoubleLinks(doubled, false)).toEqual({ ...site, doubleLinks: false });
  });

  test('assignPort splits and merges ranges', () => {
    const site = siteOf(exampleProject());
    const split = assignPort(site, 'sw1', 'FastEthernet0/4', null);
    expect(split.portAssignments.slice(0, 2)).toMatchObject([{ from: 1, to: 3 }, { from: 5, to: 8 }]);
    expect(assignPort(split, 'sw1', 'FastEthernet0/4', 'office')).toEqual(site);
  });

  test('resetToSuggestions discards manual changes', () => {
    const site = siteOf(network('large'));
    const changed = structuredClone(site);
    changed.zones[0]!.gateway = '10.10.2.9';
    changed.devices[1]!.managementIp = '10.10.3.40';
    changed.links = [];
    changed.portAssignments = [];
    let reset = resetToSuggestions(changed, 'addresses');
    reset = resetToSuggestions(reset, 'links');
    expect(resetToSuggestions(reset, 'ports')).toEqual({ ...site, devices: reset.devices });
  });

  test('connectDevices uses free ports only', () => {
    const site = siteOf(network('medium'));
    expect(connectDevices(site, 'sw3', 'sw1')).toBeUndefined(); // sw1 is full
    expect(connectDevices({ ...site, portAssignments: [] }, 'sw3', 'sw1')).toEqual({
      type: 'trunk',
      a: { device: 'sw3', port: 'GigabitEthernet0/2' },
      b: { device: 'sw1', port: 'FastEthernet0/24' },
    });
    const small = siteOf(exampleProject());
    expect(connectDevices(small, 'rt1', 'sw1')).toBeUndefined();
    expect(connectDevices({ ...small, links: [] }, 'rt1', 'sw1')).toEqual(small.links[0]);
  });

  test('removeDevice keeps the plan valid', () => {
    const site = removeDevice(siteOf(network('large')), 'sw1');
    expect(site.devices.map(({ role }) => role)).toEqual(['gateway', 'access', 'access']);
    expect(site.transit).toBeUndefined();
    expect(checkPlan({ ...network('large'), sites: [site] }).filter(({ code }) => code !== 'P05')).toEqual([]);
  });
});
