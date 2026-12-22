import { expect, test } from 'vitest';
import type { Site, Zone } from '../../src/core/model';
import { checkPlan } from '../../src/core/verify';
import { exampleProject } from '../fixtures';

const zone = (site: Site, id: string): Zone => site.zones.find((candidate) => candidate.id === id)!;
const check = (change?: (site: Site) => void) =>
  checkPlan(exampleProject(change))
    .filter(({ severity }) => severity !== 'hint') // changed VLAN IDs also trigger the readability hint
    .map(({ code, variant, severity }) => `${code} ${variant} ${severity}`);

test('the example has no findings', () => {
  expect(check()).toEqual([]);
});

test.each<[string, (site: Site) => void]>([
  ['P01 overlap error', (site) => Object.assign(zone(site, 'tech'), { subnet: '10.10.10.128/25', gateway: '10.10.10.129', dhcp: { enabled: false } })],
  ['P01 outside error', (site) => Object.assign(zone(site, 'mgmt'), { subnet: '10.20.99.0/24', gateway: '10.20.99.1' })],
  ['P01 transit error', (site) => (site.transit = { subnet: '10.10.10.0/30', routerAddress: '10.10.10.1', switchAddress: '10.10.10.2' })],
  ['P02 tooSmall error', (site) => Object.assign(zone(site, 'guest'), { hosts: 200 })],
  ['P02 poolTooSmall warning', (site) => Object.assign(zone(site, 'guest'), { hosts: 220, reservePercent: 0 })],
  ['P03 gateway error', (site) => Object.assign(zone(site, 'office'), { gateway: '10.10.11.1' })],
  ['P03 gateway error', (site) => Object.assign(zone(site, 'office'), { gateway: '10.10.10.255' })],
  ['P03 dhcpRange error', (site) => Object.assign(zone(site, 'office').dhcp, { end: '10.10.11.20' })],
  ['P03 dhcpOrder error', (site) => Object.assign(zone(site, 'office').dhcp, { start: '10.10.10.200', end: '10.10.10.100' })],
  ['P03 gatewayInPool warning', (site) => Object.assign(zone(site, 'office'), { gateway: '10.10.10.60' })],
  ['P03 wanGateway error', (site) => (site.wan = { type: 'static', address: '203.0.113.2/30', gateway: '203.0.113.9' })],
  ['P03 transitAddress error', (site) => (site.transit = { subnet: '10.10.200.0/30', routerAddress: '10.10.200.1', switchAddress: '10.10.200.1' })],
  ['P04 duplicate error', (site) => Object.assign(zone(site, 'tech'), { vlan: 10 })],
  ['P04 reserved error', (site) => Object.assign(zone(site, 'tech'), { vlan: 1003 })],
  ['P04 defaultVlan error', (site) => Object.assign(zone(site, 'tech'), { vlan: 1 })],
  ['P04 infrastructure error', (site) => Object.assign(zone(site, 'tech'), { vlan: 999 })],
])('%s', (expected, change) => {
  expect(check(change)).toEqual([expected]);
});
