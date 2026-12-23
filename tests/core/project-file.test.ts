import { describe, expect, test } from 'vitest';
import { loadProject, saveProject, siteOf } from '../../src/core/model';
import { exampleProject, readFixture } from '../fixtures';

function load(change: (data: any) => void) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const data = JSON.parse(readFixture('plan-example.json'));
  change(data);
  return loadProject(JSON.stringify(data));
}

describe('project file', () => {
  test('the example in the fixture is the one from docs/PLAN.md', () => {
    const plan = readFixture('../../docs/PLAN.md').replaceAll('\r\n', '\n');
    expect(plan).toContain(readFixture('plan-example.json').trim());
  });

  test('loads the example and fills in the default infrastructure VLANs', () => {
    const site = siteOf(exampleProject());
    expect(site.zones.map((zone) => zone.name)).toEqual(['OFFICE', 'TECH', 'GUEST', 'MGMT']);
    expect(site.vlans).toEqual({ native: 999, parking: 998 });
  });

  test('survives saving and loading', () => {
    const project = exampleProject();
    expect(loadProject(saveProject(project))).toEqual({ ok: true, project });
  });

  test('SSH is on in files without the setting and can be switched off', () => {
    expect(siteOf(exampleProject()).ssh).toBe(true);
    const project = exampleProject((site) => (site.ssh = false));
    expect(loadProject(saveProject(project))).toEqual({ ok: true, project });
  });

  test('reports broken JSON and newer versions', () => {
    expect(loadProject('{')).toMatchObject({ ok: false, reason: 'notJson' });
    expect(loadProject('null')).toMatchObject({ ok: false, reason: 'invalid' });
    expect(load((data) => (data.schemaVersion = 2))).toMatchObject({ ok: false, reason: 'newerVersion' });
  });

  test.each<[string, (data: any) => void]>([ // eslint-disable-line @typescript-eslint/no-explicit-any
    ['unknown fields, for example a password', (data) => (data.sites[0].password = 'x')],
    ['host bits in a subnet', (data) => (data.sites[0].zones[0].subnet = '10.10.10.1/24')],
    ['a public address range', (data) => (data.sites[0].addressing.supernet = '8.8.0.0/16')],
    ['non-ASCII zone names', (data) => (data.sites[0].zones[0].name = 'BÜRO')],
    ['line breaks in a hostname', (data) => (data.sites[0].devices[0].hostname = 'RT\nreload')],
    ['line breaks in the domain', (data) => (data.project.domain = 'a.b\nreload')],
    ['line breaks in a port name', (data) => (data.sites[0].links[0].a.port = 'Gi0/1\nreload')],
    ['duplicate zone names', (data) => (data.sites[0].zones[1].name = 'office')],
    ['duplicate hostnames', (data) => (data.sites[0].devices[1].hostname = 'RT-HQ-01')],
    ['rules for unknown zones', (data) => (data.sites[0].access[0].to = 'nowhere')],
    ['two rules for one pair', (data) => data.sites[0].access.push({ from: 'tech', to: 'office', mode: 'oneWay' })],
    ['links to unknown devices', (data) => (data.sites[0].links[0].a.device = 'rt9')],
    ['two sites with the same id', (data) => data.sites.push(data.sites[0])],
  ])('rejects %s', (_name, change) => {
    const result = load(change);
    expect(result).toMatchObject({ ok: false, reason: 'invalid' });
    expect(result.ok ? [] : result.details).not.toEqual([]);
  });
});
