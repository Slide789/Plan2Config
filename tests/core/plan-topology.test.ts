import { expect, test } from 'vitest';
import { siteOf, type Site } from '../../src/core/model';
import { checkPlan } from '../../src/core/verify';
import { exampleProject } from '../fixtures';
import { network } from '../fixtures/networks';

const check = (project: ReturnType<typeof exampleProject>, change: (site: Site) => void) => {
  change(siteOf(project));
  return checkPlan(project).map(({ code, variant, severity }) => `${code} ${variant} ${severity}`);
};

test.each<[string, (site: Site) => void]>([
  ['P05 notEnoughPorts error', (site) => (site.zones[0]!.wiredPorts = 30)],
  ['P05 zoneShort warning', (site) => (site.portAssignments[0]!.to = 7)],
  ['P07 unknownPort error', (site) => (site.links[0]!.b.port = 'GigabitEthernet0/3')],
  ['P07 usedTwice error', (site) => (site.portAssignments[1]!.from = 8)],
  ['P07 usedTwice error', (site) => (site.wan.port = 'GigabitEthernet0/1')],
  ['P06 unconnected error', (site) => (site.links = [])],
  ['P06 wrongLinkType error', (site) => (site.links[0]!.type = 'routed')],
  ['P08 limitTooLow warning', (site) => { site.portSecurity = true; site.zones[2]!.portLimit = 2; }],
])('small: %s', (expected, change) => {
  expect(check(exampleProject(), change)).toEqual([expected]);
});

test.each<[string, (site: Site) => void]>([
  ['P09 bundleBroken error', (site) => site.links.splice(2, 1)],
  ['P09 mixedSpeed error', (site) => (site.links[2]!.b.port = 'GigabitEthernet0/2')],
  ['P09 parallel hint', (site) => site.links.forEach((link) => delete link.bundle)],
])('redundant: %s', (expected, change) => {
  expect(check(network('redundant'), change)).toContain(expected);
});

test('a ring needs spanning tree', () => {
  const closeRing = (site: Site) =>
    site.links.push({ type: 'trunk', a: { device: 'sw2', port: 'GigabitEthernet0/2' }, b: { device: 'sw3', port: 'GigabitEthernet0/2' } });
  expect(check(network('large'), closeRing)).toEqual(['P09 ring warning']);
  expect(check(network('large'), (site) => { closeRing(site); site.spanningTree = true; })).toEqual([]);
});

test('without any device nothing can route', () => {
  const found = check(exampleProject(), (site) => Object.assign(site, { devices: [], links: [], portAssignments: [] }));
  expect(found).toContain('P06 noRoutingDevice error');
});

test('a router alone has no switch', () => {
  const found = check(exampleProject(), (site) => {
    Object.assign(site, { links: [], portAssignments: [] });
    site.devices.pop();
  });
  expect(found).toContain('P06 noSwitch error');
});

test.each<[string, (site: Site) => void]>([
  ['P07 needsModule hint', (site) => (site.links[1]!.a.port = 'GigabitEthernet1/1/1')],
  ['P06 coreNotAtRouter error', (site) => delete site.transit],
  ['P06 noInternetRouter error', (site) => { site.devices.shift(); site.links.shift(); }],
  ['P07 noWanPort error', (site) => site.links.push({ type: 'trunk', a: { device: 'rt1', port: 'GigabitEthernet0/0/0' }, b: { device: 'sw2', port: 'GigabitEthernet0/2' } })],
])('large: %s', (expected, change) => {
  expect(check(network('large'), change)).toContain(expected);
});
