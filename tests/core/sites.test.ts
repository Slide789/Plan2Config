import { describe, expect, test } from 'vitest';
import { generateConfigs, licenseSteps, manualSteps } from '../../src/core/generate';
import { linesOf, loadProject, MAX_SITES, saveProject, siteOf, vpnPeersOf, type ProjectFile, type SiteLine } from '../../src/core/model';
import { addSite, mayReachSite, removeSite, setConnection, setDeviceCount, setSiteAccess, updateSite } from '../../src/core/planner';
import { findProfile } from '../../src/core/profiles';
import { checkPlan } from '../../src/core/verify';
import { network } from '../fixtures/networks';

const add = (project: ProjectFile) => addSite(project, (number) => `Branch ${number}`);
const lineOf = (project: ProjectFile) => project.siteLinks[0] as SiteLine;
const variants = (project: ProjectFile) => checkPlan(project).map(({ code, variant }) => `${code} ${variant}`);

describe('planning several sites', () => {
  test('a new site is complete, connected and free of findings', () => {
    const project = add(network('medium'));
    const branch = project.sites[1]!;
    expect(branch).toMatchObject({ id: 'br1', name: 'Branch 1', addressing: { supernet: '10.20.0.0/16' } });
    expect(branch.devices.map((device) => device.hostname)).toEqual(['RT-BR1-01', 'SW-BR1-01']);
    expect(siteOf(project)).toEqual(siteOf(network('medium')));
    expect(checkPlan(project)).toEqual([]);
    expect(loadProject(saveProject(project))).toEqual({ ok: true, project });
  });

  test('a removed site leaves nothing behind', () => {
    const project = removeSite(add(network('medium')), 'br1');
    expect(project).toEqual({ ...network('medium'), siteAccess: [] });
  });

  test('all sites have their own ranges and connections', () => {
    let project = network('medium');
    while (project.sites.length < MAX_SITES) project = add(project);
    expect(project.sites.map((site) => site.addressing.supernet)).toEqual(['10.10.0.0/16', '10.20.0.0/16', '10.30.0.0/16', '10.40.0.0/16']);
    expect(new Set(project.sites.flatMap(({ wan }) => (wan.type === 'static' ? wan.address : []))).size).toBe(4);
    // The 2911 has one port for the internet, one for the switch and only one left. The other sites use a VPN.
    expect(project.siteLinks.map((link) => link.type)).toEqual(['line', 'vpn', 'vpn']);
    expect(checkPlan(project)).toEqual([]);
  });

  test('without a connection the configurations contain no OSPF and permit nothing to the other site', () => {
    const project = setConnection(network('sites'), 'hq', 'br1');
    expect(variants(project)).toEqual(['P10 notConnected', 'P10 notConnected']);
    const texts = generateConfigs(project).map(({ text }) => text);
    expect(texts.join('')).not.toContain('router ospf');
    expect(texts[0]).not.toMatch(/permit .* 10\.20\./);
    const again = setConnection(project, 'hq', 'br1', 'line');
    expect(checkPlan(again)).toEqual([]);
    expect(linesOf(again, siteOf(again))[0]).toMatchObject({ port: 'GigabitEthernet0/2', address: '172.31.255.253' });
  });

  test('access between sites works per direction', () => {
    const [office, server] = [{ site: 'br1', zone: 'office' }, { site: 'hq', zone: 'server' }];
    const project = network('sites');
    expect([mayReachSite(project, office, server), mayReachSite(project, server, office)]).toEqual([true, false]);
    const both = setSiteAccess(project, server, office, true);
    expect([mayReachSite(both, office, server), mayReachSite(both, server, office)]).toEqual([true, true]);
    const reverse = setSiteAccess(both, office, server, false);
    expect([mayReachSite(reverse, office, server), mayReachSite(reverse, server, office)]).toEqual([false, true]);
  });

  test('rules for a removed zone disappear', () => {
    const project = network('sites');
    const branch = structuredClone(project.sites[1]!);
    Object.assign(branch, { zones: branch.zones.slice(1), access: [], portAssignments: [] });
    expect(updateSite(project, branch).siteAccess).not.toContainEqual(expect.objectContaining({ from: { site: 'br1', zone: 'office' } }));
  });
});

test.each<[string, (project: ProjectFile) => void]>([
  ['P10 overlap', (project) => (project.sites[1]!.addressing.supernet = '10.10.0.0/16')],
  ['P10 sameAddress', (project) => (project.sites[1]!.wan = structuredClone(project.sites[0]!.wan))],
  ['P10 lineSubnet', (project) => (lineOf(project).subnet = '10.20.200.0/30')],
  ['P10 noPort', (project) => (project.sites[1] = setDeviceCount(setDeviceCount(project.sites[1]!, 'isr-2911', 0), 'isr-4321', 1))],
  ['P07 usedTwice', (project) => (lineOf(project).a.port = 'GigabitEthernet0/1')],
  ['P07 unknownPort', (project) => (lineOf(project).a.port = 'GigabitEthernet9/9')],
])('finds %s', (expected, change) => {
  const project = structuredClone(network('sites'));
  change(project);
  expect(variants(project)).toContain(expected);
});

test.each<[string, (project: ProjectFile) => void]>([
  ['a link to an unknown site', (project) => (project.siteLinks[0]!.b.site = 'br9')],
  ['a link to the same site', (project) => (project.siteLinks[0]!.b.site = 'hq')],
  ['two links between the same sites', (project) => project.siteLinks.push(project.siteLinks[0]!)],
  ['the same hostname at two sites', (project) => (project.sites[1]!.devices[0]!.hostname = 'RT-HQ-01')],
  ['access for an unknown zone', (project) => (project.siteAccess![0]!.to.zone = 'nowhere')],
  ['site access inside one site', (project) => (project.siteAccess![0]!.to = { site: 'hq', zone: 'server' })],
])('the project file rejects %s', (_name, change) => {
  const project = structuredClone(network('sites'));
  change(project);
  expect(loadProject(saveProject(project))).toMatchObject({ ok: false, reason: 'invalid' });
});

describe('VPN', () => {
  test('gives both sites a fixed address', () => {
    const project = add(network('small'));
    expect(project.siteLinks).toEqual([{ type: 'vpn', a: { site: 'hq' }, b: { site: 'br1' } }]);
    const dynamic = setConnection(
      { ...project, siteLinks: [], sites: project.sites.map((site) => ({ ...site, wan: { type: 'dhcp' } })) },
      'hq',
      'br1',
      'vpn',
    );
    expect(dynamic.sites.map((site) => site.wan)).toEqual([
      { type: 'static', address: '203.0.113.2/30', gateway: '203.0.113.1' },
      { type: 'static', address: '203.0.113.6/30', gateway: '203.0.113.5' },
    ]);
    expect(checkPlan(dynamic)).toEqual([]);
  });

  test('the plan reports a missing address and an unconfirmed router', () => {
    const project = network('vpn');
    project.sites[1]!.wan = { type: 'dhcp' };
    project.sites[1] = setDeviceCount(setDeviceCount(project.sites[1]!, 'isr-1941', 0), 'isr-4331', 1);
    expect(variants(project)).toEqual(expect.arrayContaining(['P10 needsFixedAddress', 'P10 vpnUnconfirmed']));
  });

  test('the key is a placeholder in the manual steps and never in a configuration', () => {
    const project = network('vpn');
    expect(manualSteps(true, vpnPeersOf(project, siteOf(project)))).toContain('crypto isakmp key <VPN-KEY> address 203.0.113.6');
    expect(generateConfigs(project).map(({ text }) => text).join('')).not.toContain('isakmp key');
  });

  test('only routers with a licence need an extra restart', () => {
    expect(licenseSteps(findProfile('isr-2911')!)).toContain('license boot module c2900 technology-package securityk9');
    expect(licenseSteps(findProfile('isr-4321')!)).toEqual([]);
  });

  test('a VPN does not lead on to a third site', () => {
    let project = add(add(network('vpn')));
    project = setSiteAccess(project, { site: 'br1', zone: 'office' }, { site: 'br2', zone: 'office' }, true);
    const branch = generateConfigs(project).find(({ device }) => device.id === 'br1-rt1')!.text;
    expect(branch).not.toMatch(/permit .* 10\.30\./);
  });
});
