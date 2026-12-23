// Tests to run in Packet Tracer. They are derived from the plan only, never from the generated
// configurations. Otherwise a mistake of the generator would also appear in the expected results.
import { firstHost, formatIp, isHostOf, lastHost, netmask, overlaps, parseInterfaceAddress, parseIp, parseSubnet } from '../ip';
import {
  assignedPorts,
  deviceOf,
  gatewayRouter,
  hasRemoteAccess,
  managementZone,
  mayConnect,
  reachableSites,
  remoteRules,
  routingDevice,
  type ProjectFile,
  type Site,
  type Zone,
} from '../model';

/** Every kind has texts in the language files under test.kind.<kind> and test.help.<kind>. */
export const TEST_KINDS = ['address', 'gateway', 'zone', 'site', 'internet', 'ssh', 'telnet'] as const;
export type TestKind = (typeof TEST_KINDS)[number];

/** A computer that stands for its whole zone. */
export interface TestPc {
  zone: Zone;
  device: string;
  port: string;
  /** With DHCP this is only the expected address, the device decides. */
  address: string;
  mask: string;
}

export interface TestCase {
  /** Contains everything that matters for the result. A changed test therefore counts as not done yet. */
  id: string;
  kind: TestKind;
  /** Id of the zone whose computer runs the command. */
  from: string;
  /** Zone id for the kinds "zone" and "site", host name for "ssh" and "telnet", otherwise empty. */
  target: string;
  /** Site of the target for the kind "site". */
  targetSite?: string;
  command: string;
  /** False if the connection has to be blocked. */
  works: boolean;
}

/** Addresses that belong to routers and switches. */
const deviceAddresses = (site: Site): Set<string> =>
  new Set([...site.zones.map((zone) => zone.gateway), ...site.devices.flatMap((device) => device.managementIp ?? [])]);

function firstFreeAddress(site: Site, zone: Zone): string | undefined {
  const taken = deviceAddresses(site);
  const subnet = parseSubnet(zone.subnet);
  const start = zone.dhcp.enabled ? parseIp(zone.dhcp.start) : firstHost(subnet);
  const end = zone.dhcp.enabled ? parseIp(zone.dhcp.end) : lastHost(subnet);
  for (let address = start; address <= end; address++) {
    if (!taken.has(formatIp(address))) return formatIp(address);
  }
  return undefined;
}

/** True if DHCP may hand out this address in the zone. */
export function isDhcpAddress(zone: Zone, address: string): boolean {
  if (!zone.dhcp.enabled) return false;
  const value = parseIp(address);
  return value >= parseIp(zone.dhcp.start) && value <= parseIp(zone.dhcp.end) && isHostOf(value, parseSubnet(zone.subnet));
}

/**
 * One computer per zone, at the first port of the zone. Zones without a port are left out.
 * reported: addresses that DHCP has really assigned, by zone id.
 */
export function testPcs(site: Site, reported: Record<string, string> = {}): TestPc[] {
  return site.zones.flatMap((zone) => {
    const assignment = site.portAssignments.find((candidate) => candidate.zone === zone.id);
    const real = reported[zone.id];
    const address = real && isDhcpAddress(zone, real) ? real : firstFreeAddress(site, zone);
    if (!assignment || !address) return [];
    return {
      zone,
      device: deviceOf(site, assignment.device).hostname,
      port: assignedPorts(assignment)[0]!,
      address,
      mask: netmask(parseSubnet(zone.subnet).prefix),
    };
  });
}

/** A computer at another site. */
export interface OtherPc extends TestPc {
  site: Site;
  /** Zones of the own site that may open a connection to it. */
  openFor: string[];
}

/** The computers at all sites that are connected to this one. reported: assigned addresses by site and zone. */
export const otherPcs = (
  project: ProjectFile,
  site: Site,
  reported: Record<string, Record<string, string>> = {},
): OtherPc[] =>
  reachableSites(project, site.id).flatMap((other) =>
    testPcs(other, reported[other.id]).map((pc) => ({
      ...pc,
      site: other,
      openFor: site.zones
        .filter((zone) => remoteRules(project, site, zone).some((rule) => rule.zone === pc.zone && rule.mayStart))
        .map((zone) => zone.id),
    })),
  );

/** A small provider network, so that internet access can be tested without the internet. */
export interface TestProvider {
  server: { address: string; mask: string; gateway: string };
  /** Configuration of the provider router, a 2911. */
  config: string;
}

// Networks reserved for documentation (RFC 5737). The second one is used if the first one is the WAN network.
const SERVER_NETS = ['198.51.100.0/24', '192.0.2.0/24'].map(parseSubnet);

export function testProvider({ wan }: Site): TestProvider {
  const gateway = wan.type === 'static' ? wan.gateway : '203.0.113.1';
  const { subnet } = parseInterfaceAddress(wan.type === 'static' ? wan.address : '203.0.113.0/30');
  const serverNet = SERVER_NETS.find((net) => !overlaps(net, subnet))!;
  const server = {
    address: formatIp(serverNet.network + 10),
    mask: netmask(serverNet.prefix),
    gateway: formatIp(firstHost(serverNet)),
  };
  const mask = netmask(subnet.prefix);
  const config = [
    'hostname ISP',
    'interface GigabitEthernet0/0',
    ` ip address ${gateway} ${mask}`,
    ' no shutdown',
    'interface GigabitEthernet0/1',
    ` ip address ${server.gateway} ${server.mask}`,
    ' no shutdown',
    ...(wan.type === 'dhcp'
      ? [
          `ip dhcp excluded-address ${gateway}`,
          'ip dhcp pool CUSTOMER',
          ` network ${formatIp(subnet.network)} ${mask}`,
          ` default-router ${gateway}`,
        ]
      : []),
    'end',
  ].join('\n');
  return { server, config };
}

type Draft = Omit<TestCase, 'id' | 'from'>;

/** Remote access: SSH only from the management zones, Telnet never. */
function remoteTests(site: Site, zone: Zone): Draft[] {
  const routing = routingDevice(site);
  if (!routing) return [];
  const connect = (kind: 'ssh' | 'telnet', target: string, address: string, works: boolean): Draft => ({
    kind,
    target,
    command: kind === 'ssh' ? `ssh -l admin ${address}` : `telnet ${address}`,
    works,
  });
  if (zone.role !== 'management') return [connect('ssh', routing.hostname, zone.gateway, false)];

  const home = managementZone(site)!;
  const switches = site.devices.flatMap(({ hostname, managementIp }) =>
    managementIp ? [{ hostname, address: managementIp }] : [],
  );
  // No access list is in the way inside the same network, so this shows what the switch itself accepts.
  const nearest =
    zone.id === home.id && switches[0] ? switches[0] : { hostname: routing.hostname, address: zone.gateway };
  const telnet = connect('telnet', nearest.hostname, nearest.address, false);
  if (!hasRemoteAccess(site)) return [connect('ssh', nearest.hostname, nearest.address, false), telnet];

  const router = gatewayRouter(site);
  const reachesSwitches = zone.id === home.id || mayConnect(site, zone.id, home.id);
  return [
    connect('ssh', routing.hostname, zone.gateway, true),
    ...(router && site.transit && router.id !== routing.id
      ? [connect('ssh', router.hostname, site.transit.routerAddress, true)]
      : []),
    ...switches.map(({ hostname, address }) => connect('ssh', hostname, address, reachesSwitches)),
    telnet,
  ];
}

/** All tests, ordered by computer. The plan must not contain errors, see checkPlan(). */
export function testCases(site: Site, pcs: TestPc[], others: OtherPc[] = []): TestCase[] {
  const { server } = testProvider(site);
  return pcs.flatMap(({ zone }) => {
    const ping = (kind: TestKind, address: string, works: boolean, target = ''): Draft => ({
      kind,
      target,
      command: `ping ${address}`,
      works,
    });
    const drafts: Draft[] = [
      ...(zone.dhcp.enabled ? [{ kind: 'address', target: '', command: 'ipconfig', works: true } as const] : []),
      ping('gateway', zone.gateway, true),
      ...pcs
        .filter((other) => other.zone.id !== zone.id)
        .map((other) => ping('zone', other.address, mayConnect(site, zone.id, other.zone.id), other.zone.id)),
      ...others.map((other) => ({
        ...ping('site', other.address, other.openFor.includes(zone.id), other.zone.id),
        targetSite: other.site.id,
      })),
      ping('internet', server.address, zone.internet),
      ...remoteTests(site, zone),
    ];
    return drafts.map((draft) => {
      const range = draft.kind === 'address' && zone.dhcp.enabled ? `${zone.dhcp.start}-${zone.dhcp.end}` : '';
      const id = [zone.id, draft.kind, draft.target, draft.command, draft.works, range].join(' ');
      return { ...draft, id, from: zone.id };
    });
  });
}
