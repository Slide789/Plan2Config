import { describe, expect, test } from 'vitest';
import { generateConfigs } from '../../src/core/generate';
import { parseIp } from '../../src/core/ip';
import { routingDevice, siteOf, type ProjectFile, type Site } from '../../src/core/model';
import { otherPcs, testCases, testPcs, testProvider, type TestCase } from '../../src/core/testplan';
import { readDevice } from '../../src/core/verify';
import { evaluate } from '../../src/core/verify/acl';
import { exampleProject } from '../fixtures';
import { network, NETWORK_NAMES } from '../fixtures/networks';

const testsOf = (site: Site, reported?: Record<string, string>) => testCases(site, testPcs(site, reported));
const summary = (tests: TestCase[], from: string) =>
  tests.filter((item) => item.from === from).map(({ command, works }) => `${works ? '+' : '-'} ${command}`);

/** Sends the packets of a test through the access lists of the generated configuration. */
function passes(project: ProjectFile, { from, kind, target, command }: TestCase): boolean {
  const site = siteOf(project);
  const text = generateConfigs(project).find(({ device }) => device.id === routingDevice(site)!.id)!.text;
  const lists = readDevice(text).config.accessLists;
  const pcs = testPcs(site);
  const own = pcs.find(({ zone }) => zone.id === from)!;
  const source = parseIp(own.address);
  const destination = parseIp(command.split(' ').at(-1)!);
  const entries = lists[`${own.zone.name}-IN`];
  expect(entries).toBeDefined();
  if (kind === 'ssh' || kind === 'telnet') {
    const destinationPort = kind === 'ssh' ? 22 : 23;
    return evaluate(entries, { protocol: 'tcp', source, destination, sourcePort: 50000, destinationPort }) === 'permit';
  }
  if (evaluate(entries, { protocol: 'icmp', icmpType: 'echo', source, destination }) !== 'permit') return false;
  if (kind !== 'zone') return true;
  const other = pcs.find(({ zone }) => zone.id === target)!;
  const reply = { protocol: 'icmp', icmpType: 'echo-reply', source: destination, destination: source } as const;
  return evaluate(lists[`${other.zone.name}-IN`], reply) === 'permit';
}

describe.each(NETWORK_NAMES)('%s', (name) => {
  test('the generated access lists behave as the tests expect', () => {
    const project = network(name);
    const site = siteOf(project);
    const switchAddresses = site.devices.flatMap(({ managementIp }) => managementIp ?? []);
    const tests = testsOf(site).filter(
      // Traffic inside one network does not pass an access list.
      ({ kind, command }) => kind !== 'address' && !switchAddresses.includes(command.split(' ').at(-1)!),
    );
    // The smallest networks have three zones.
    expect(tests.length).toBeGreaterThan(10);
    for (const item of tests) expect(passes(project, item), item.id).toBe(item.works);
  });

  test('every test has its own id', () => {
    const ids = testsOf(siteOf(network(name))).map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

test('lists what each computer has to do', () => {
  const tests = testsOf(siteOf(exampleProject()));
  expect(summary(tests, 'guest')).toEqual([
    '+ ipconfig',
    '+ ping 10.10.30.1',
    '- ping 10.10.10.51',
    '- ping 10.10.20.51',
    '- ping 10.10.99.2',
    '+ ping 198.51.100.10',
    '- ssh -l admin 10.10.30.1',
  ]);
  expect(summary(tests, 'mgmt')).toEqual([
    '+ ping 10.10.99.1',
    '+ ping 10.10.10.51',
    '+ ping 10.10.20.51',
    '- ping 10.10.30.51',
    '- ping 198.51.100.10',
    '+ ssh -l admin 10.10.99.1',
    '+ ssh -l admin 10.10.99.11',
    '- telnet 10.10.99.11',
  ]);
});

test('reaches the router behind a layer 3 switch at its transit address', () => {
  const site = siteOf(network('large'));
  const commands = summary(testsOf(site), 'mgmt').filter((line) => line.includes('ssh'));
  expect(commands).toEqual([
    '+ ssh -l admin 10.10.3.33',
    '+ ssh -l admin 10.10.255.253',
    '+ ssh -l admin 10.10.3.43',
    '+ ssh -l admin 10.10.3.44',
  ]);
});

test('without SSH in the plan, nobody may log in', () => {
  const project = exampleProject((site) => (site.ssh = false));
  const remote = testsOf(siteOf(project)).filter(({ kind }) => kind === 'ssh' || kind === 'telnet');
  expect(remote).toHaveLength(5);
  expect(remote.every(({ works }) => !works)).toBe(true);
});

test('uses the address a computer has really received', () => {
  const site = siteOf(exampleProject());
  expect(summary(testsOf(site, { office: '10.10.10.60' }), 'tech')).toContain('+ ping 10.10.10.60');
  // An address from an older plan is ignored.
  expect(summary(testsOf(site, { office: '10.99.0.60' }), 'tech')).toContain('+ ping 10.10.10.51');
});

test('computers do not get the address of a device', () => {
  const project = exampleProject((site) => (site.devices[1]!.managementIp = '10.10.99.2'));
  expect(testPcs(siteOf(project)).find(({ zone }) => zone.id === 'mgmt')).toMatchObject({
    device: 'SW-HQ-01',
    port: 'FastEthernet0/21',
    address: '10.10.99.3',
    mask: '255.255.255.0',
  });
});

test('zones without a port are left out', () => {
  const project = exampleProject((site) => {
    site.portAssignments = site.portAssignments.filter(({ zone }) => zone !== 'guest');
  });
  const tests = testsOf(siteOf(project));
  expect(tests.some(({ from, target }) => from === 'guest' || target === 'guest')).toBe(false);
});

test('only a changed rule changes the ids of the tests it affects', () => {
  const ids = (project: ProjectFile) => testsOf(siteOf(project)).map(({ id }) => id);
  const before = new Set(ids(exampleProject()));
  const after = ids(exampleProject((site) => site.access.push({ from: 'guest', to: 'office', mode: 'oneWay' })));
  expect(after.filter((id) => !before.has(id))).toEqual(['guest zone office ping 10.10.10.51 true ']);
});

test('computers at other sites are tested in both directions', () => {
  const project = network('sites');
  const [main, branch] = project.sites as [Site, Site];
  const lines = (site: Site, from: string) =>
    summary(testCases(site, testPcs(site), otherPcs(project, site)).filter(({ kind }) => kind === 'site'), from);
  // The branch may open connections to the servers, but not the other way round.
  expect(lines(branch, 'office')).toEqual(['+ ping 10.10.10.51', '+ ping 10.10.20.2', '- ping 10.10.99.2']);
  expect(lines(main, 'server')).toEqual(['- ping 10.20.10.51', '- ping 10.20.99.2']);
  expect(otherPcs(project, main, { br1: { office: '10.20.10.60' } })[0]).toMatchObject({ address: '10.20.10.60' });
  expect(otherPcs({ ...project, siteLinks: [] }, main)).toEqual([]);
});

describe('provider', () => {
  test('is the gateway of a fixed address', () => {
    const { config } = testProvider(siteOf(exampleProject()));
    expect(config).toContain('ip address 203.0.113.1 255.255.255.252');
    expect(config).not.toContain('dhcp');
  });

  test('hands out an address if the plan uses DHCP', () => {
    const { config } = testProvider(siteOf(network('large')));
    expect(config).toContain('ip dhcp pool CUSTOMER\n network 203.0.113.0 255.255.255.252\n default-router 203.0.113.1');
  });

  test('connects both ends of a VPN', () => {
    const project = network('vpn');
    const [main, branch] = project.sites as [Site, Site];
    const provider = testProvider(branch, project);
    expect(provider).toEqual(testProvider(main, project));
    expect(provider.cables.map(({ port, site }) => `${port} ${site.id}`)).toEqual(['GigabitEthernet0/0 hq', 'GigabitEthernet0/2 br1']);
    expect(provider.config).toContain('interface GigabitEthernet0/2\n ip address 203.0.113.5 255.255.255.252');
    expect(otherPcs(project, main).every(({ kind }) => kind === 'vpn')).toBe(true);
  });

  test('puts the server in a network that differs from the WAN', () => {
    const project = exampleProject((site) => {
      site.wan = { type: 'static', address: '198.51.100.6/29', gateway: '198.51.100.1' };
    });
    expect(testProvider(siteOf(project)).server.address).toBe('192.0.2.10');
  });
});
