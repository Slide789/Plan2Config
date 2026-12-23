import { firstHost, formatIp, lastHost, netmask, parseIp, parseSubnet } from '../ip';
import { gatewayRouter, linksOf, managementZone, remoteRules, wanPort, type Device, type ProjectFile, type Site, type Zone } from '../model';
import type { ParsedConfig, ParsedInterface } from '../parse';
import { evaluate, type Packet } from './acl';
import { gatewayInterface, managementZones, sampleHosts } from './context';
import { finding, type Finding } from './findings';

/** True if the interface or, for a subinterface, its physical port is switched off. */
function isDown(config: ParsedConfig, parsed: ParsedInterface): boolean {
  const parent = config.interfaces[parsed.name.replace(/\.\d+$/, '')];
  return parsed.shutdown || parent?.shutdown === true;
}

/** C04: the gateway of a zone is missing or has a wrong address. */
export function checkGatewayAddresses(site: Site, device: Device, config: ParsedConfig): Finding[] {
  return site.zones.flatMap((zone) => {
    const parsed = gatewayInterface(device, config, zone);
    const mask = netmask(parseSubnet(zone.subnet).prefix);
    const params = { device: device.hostname, zone: zone.name, vlan: zone.vlan, expected: `${zone.gateway} ${mask}` };
    if (!parsed?.address) return [finding('C04', 'missing', 'error', params, device.id)];
    const actual = parsed.address === 'dhcp' ? 'dhcp' : `${parsed.address.ip} ${parsed.address.mask}`;
    if (actual !== params.expected) {
      return [finding('C04', 'wrongAddress', 'error', { ...params, actual, port: parsed.name }, device.id)];
    }
    if (isDown(config, parsed)) {
      return [finding('C04', 'shutdown', 'error', { ...params, port: parsed.name }, device.id)];
    }
    return [];
  });
}

/** C05 and C06: the DHCP pool hands out a wrong gateway or addresses that must stay free. */
export function checkDhcp(site: Site, device: Device, config: ParsedConfig): Finding[] {
  return site.zones.flatMap((zone) => {
    if (!zone.dhcp.enabled) return [];
    const subnet = parseSubnet(zone.subnet);
    const params = { device: device.hostname, zone: zone.name, gateway: zone.gateway, subnet: zone.subnet };
    const pool = config.dhcpPools.find(
      ({ network }) => network?.ip === formatIp(subnet.network) && network.mask === netmask(subnet.prefix),
    );
    if (!pool) return [finding('C05', 'missing', 'error', params, device.id)];
    const findings: Finding[] = [];
    if (pool.defaultRouter !== zone.gateway) {
      const actual = pool.defaultRouter ?? '-';
      findings.push(finding('C05', 'wrongGateway', 'error', { ...params, actual }, device.id));
    }

    const excluded = config.dhcpExcluded.map(({ from, to }) => [parseIp(from), parseIp(to)] as const);
    const isExcluded = (address: number) => excluded.some(([from, to]) => address >= from && address <= to);
    const start = parseIp(zone.dhcp.start);
    const end = parseIp(zone.dhcp.end);
    const fixed = [zone.gateway];
    if (managementZone(site)?.id === zone.id) fixed.push(...site.devices.flatMap((other) => other.managementIp ?? []));
    const reserved = new Set(fixed.map(parseIp));
    for (let address = firstHost(subnet); address <= lastHost(subnet); address++) {
      if (address < start || address > end) reserved.add(address);
    }
    const leaked = [...reserved].filter((address) => !isExcluded(address)).sort((a, b) => a - b);
    if (leaked.length > 0) {
      findings.push(
        finding(
          'C06',
          'notExcluded',
          'error',
          { ...params, first: formatIp(leaked[0]!), last: formatIp(leaked.at(-1)!), count: leaked.length },
          device.id,
        ),
      );
    }
    return findings;
  });
}

const INTERNET_HOSTS = ['8.8.8.8', '198.51.100.7'].map(parseIp);

/** C07 and C08: a zone with internet access is not translated. */
export function checkNat(site: Site, router: Device, config: ParsedConfig): Finding[] {
  const zones = site.zones.filter((zone) => zone.internet);
  if (zones.length === 0) return [];
  const findings: Finding[] = [];
  const outside = wanPort(site) ?? '';
  const device = router.hostname;

  const rule = config.natRules.find((candidate) => candidate.outside === outside);
  if (!rule) {
    findings.push(finding('C07', 'noRule', 'error', { device, port: outside }, router.id));
  } else {
    if (!rule.overload) findings.push(finding('C07', 'noOverload', 'error', { device }, router.id));
    const list = config.accessLists[rule.accessList];
    for (const zone of zones) {
      // Unlike an access group, a NAT rule with a missing list translates nothing.
      const translated =
        list !== undefined &&
        sampleHosts(zone).every(
          (source) => evaluate(list, { protocol: 'tcp', source, destination: INTERNET_HOSTS[0]! }) !== 'deny',
        );
      if (!translated) {
        findings.push(
          finding('C07', 'missing', 'error', { device, zone: zone.name, subnet: zone.subnet, list: rule.accessList }, router.id),
        );
      }
    }
  }

  if (config.interfaces[outside]?.nat !== 'outside') {
    findings.push(finding('C08', 'outside', 'error', { device, port: outside }, router.id));
  }
  const insidePorts = site.devices.some((candidate) => candidate.role === 'core')
    ? linksOf(site, router.id).map(({ own }) => own.port)
    : zones.flatMap((zone) => gatewayInterface(router, config, zone)?.name ?? []);
  for (const port of insidePorts) {
    if (config.interfaces[port]?.nat !== 'inside') {
      findings.push(finding('C08', 'inside', 'error', { device, port }, router.id));
    }
  }
  return findings;
}

type Relation = 'allowed' | 'repliesOnly' | 'blocked';

function relation(site: Site, from: Zone, to: Zone): Relation {
  const rule = site.access.find(
    (candidate) =>
      (candidate.from === from.id && candidate.to === to.id) || (candidate.from === to.id && candidate.to === from.id),
  );
  if (!rule) return 'blocked';
  return rule.mode === 'both' || rule.from === from.id ? 'allowed' : 'repliesOnly';
}

/** Typical traffic. "reply" marks packets that only answer a connection from the other side. */
const TRAFFIC: { packet: Omit<Packet, 'source' | 'destination'>; reply: boolean }[] = [
  { packet: { protocol: 'tcp', sourcePort: 50000, destinationPort: 22 }, reply: false },
  { packet: { protocol: 'tcp', sourcePort: 50000, destinationPort: 443 }, reply: false },
  { packet: { protocol: 'udp', sourcePort: 50000, destinationPort: 53 }, reply: false },
  { packet: { protocol: 'icmp', icmpType: 'echo' }, reply: false },
  { packet: { protocol: 'tcp', sourcePort: 443, destinationPort: 50000, established: true }, reply: true },
  { packet: { protocol: 'icmp', icmpType: 'echo-reply' }, reply: true },
];

/** C09: an access list is missing, has the wrong direction or contradicts the access table. */
export function checkAccessLists(project: ProjectFile, site: Site, device: Device, config: ParsedConfig): Finding[] {
  return site.zones.flatMap((zone) => {
    const parsed = gatewayInterface(device, config, zone);
    if (!parsed) return []; // reported by C04
    const params = { device: device.hostname, zone: zone.name, port: parsed.name };
    const inbound = parsed.accessGroups.filter((group) => group.direction === 'in').at(-1);
    if (parsed.accessGroups.some((group) => group.direction === 'out')) {
      return [finding('C09', 'direction', 'error', params, device.id)];
    }
    if (!inbound) return [finding('C09', 'missing', 'error', params, device.id)];
    const entries = config.accessLists[inbound.list];
    if (!entries || entries.length === 0) {
      return [finding('C09', 'undefinedList', 'error', { ...params, list: inbound.list }, device.id)];
    }
    return simulateTraffic(project, site, zone, entries, { ...params, list: inbound.list }, device.id);
  });
}

function simulateTraffic(
  project: ProjectFile,
  site: Site,
  zone: Zone,
  entries: ParsedConfig['accessLists'][string],
  params: Finding['params'],
  deviceId: string,
): Finding[] {
  const results = new Map<string, Finding>();
  const sources = sampleHosts(zone);
  const expectVerdict = (packet: Packet, expected: 'permit' | 'deny', target: string) => {
    const verdict = evaluate(entries, packet);
    if (verdict === expected) return;
    const variant = verdict === 'unknown' ? 'notCheckable' : expected === 'deny' ? 'tooOpen' : 'tooStrict';
    const severity = verdict === 'unknown' ? 'hint' : 'error';
    // One finding per target is enough, no matter how many packets show the problem.
    const key = verdict === 'unknown' ? variant : `${variant} ${target}`;
    if (!results.has(key)) results.set(key, finding('C09', variant, severity, { ...params, target }, deviceId));
  };
  const send = (destination: number, expected: (reply: boolean) => 'permit' | 'deny', target: string) => {
    for (const source of sources) {
      for (const { packet, reply } of TRAFFIC) {
        expectVerdict({ ...packet, source, destination }, expected(reply), target);
      }
    }
  };

  if (zone.dhcp.enabled) {
    const discover = { source: 0, destination: parseIp('255.255.255.255'), sourcePort: 68, destinationPort: 67 };
    expectVerdict({ protocol: 'udp', ...discover }, 'permit', 'DHCP');
  }
  const gateway = parseIp(zone.gateway);
  for (const source of sources) {
    expectVerdict({ protocol: 'icmp', icmpType: 'echo', source, destination: gateway }, 'permit', zone.gateway);
  }
  if (site.ssh && zone.role === 'management') {
    for (const address of [zone.gateway, ...(site.transit ? [site.transit.routerAddress] : [])]) {
      for (const source of sources) {
        const ssh = { sourcePort: 50000, destinationPort: 22 };
        expectVerdict({ protocol: 'tcp', source, destination: parseIp(address), ...ssh }, 'permit', `SSH ${address}`);
      }
    }
  }
  for (const other of site.zones) {
    if (other.id === zone.id) continue;
    const allowed = relation(site, zone, other);
    for (const destination of sampleHosts(other)) {
      send(
        destination,
        (reply) => (allowed === 'allowed' || (allowed === 'repliesOnly' && reply) ? 'permit' : 'deny'),
        other.name,
      );
    }
  }
  const remote = remoteRules(project, site, zone);
  for (const otherSite of project.sites) {
    if (otherSite.id === site.id) continue;
    for (const other of otherSite.zones) {
      const rule = remote.find((candidate) => candidate.zone === other);
      for (const destination of sampleHosts(other)) {
        send(destination, (reply) => (rule && (rule.mayStart || reply) ? 'permit' : 'deny'), `${otherSite.name} ${other.name}`);
      }
    }
  }
  for (const destination of INTERNET_HOSTS) send(destination, () => (zone.internet ? 'permit' : 'deny'), 'Internet');
  return [...results.values()];
}

/** C10: Telnet is possible, SSH is not limited to the management zones or is on although the plan has it off. */
export function checkRemoteAccess(site: Site, device: Device, config: ParsedConfig): Finding[] {
  const params = { device: device.hostname };
  if (config.vtyLines.length === 0) return [finding('C10', 'noVty', 'warning', params, device.id)];
  const zones = managementZones(site);
  const findings = new Map<string, Finding>();
  const report = (variant: 'telnet' | 'shouldBeOff' | 'noAccessClass' | 'accessClassOpen' | 'accessClassBlocks', line: string) => {
    if (!findings.has(variant)) {
      findings.set(variant, finding('C10', variant, 'error', { ...params, line }, device.id));
    }
  };

  for (const { from, to, transportInput, accessClassIn } of config.vtyLines) {
    const line = `line vty ${from} ${to}`;
    if (transportInput?.join() === 'none') continue;
    // Without the command, older IOS versions accept Telnet.
    if (transportInput?.join() !== 'ssh') report('telnet', line);
    if (!site.ssh || zones.length === 0) {
      report('shouldBeOff', line);
      continue;
    }
    const list = accessClassIn === undefined ? undefined : config.accessLists[accessClassIn];
    if (!list || list.length === 0) {
      report('noAccessClass', line);
      continue;
    }
    const permits = (source: number) =>
      evaluate(list, { protocol: 'tcp', source, destination: 0, sourcePort: 50000, destinationPort: 22 }) === 'permit';
    if (!zones.flatMap(sampleHosts).every(permits)) report('accessClassBlocks', line);
    const others = site.zones.filter((zone) => zone.role !== 'management').flatMap(sampleHosts);
    if ([...others, ...INTERNET_HOSTS].some(permits)) report('accessClassOpen', line);
  }
  return [...findings.values()];
}

/** Differences from the plan that are not covered by C01 to C10. */
export function checkDeviations(site: Site, device: Device, config: ParsedConfig): Finding[] {
  const findings: Finding[] = [];
  const host = device.hostname;
  if (config.hostname !== host) {
    findings.push(finding('D01', 'hostname', 'warning', { device: host, actual: config.hostname ?? '-' }, device.id));
  }

  const expectAddress = (port: string, address: string, prefix: number) => {
    const parsed = config.interfaces[port];
    const expected = `${address} ${netmask(prefix)}`;
    const actual = parsed?.address === 'dhcp' ? 'dhcp' : parsed?.address ? `${parsed.address.ip} ${parsed.address.mask}` : '-';
    const params = { device: host, port, expected, actual };
    if (actual !== expected) findings.push(finding('D03', 'address', 'error', params, device.id));
    else if (parsed?.shutdown) findings.push(finding('D03', 'shutdown', 'error', params, device.id));
  };
  const expectRoute = (network: string, mask: string, target: string) => {
    const exists = config.routes.some(
      (route) => route.network === network && route.mask === mask && route.target === target,
    );
    if (!exists) {
      findings.push(
        finding('D04', 'route', 'error', { device: host, route: `${network} ${mask} ${target}` }, device.id),
      );
    }
  };

  if (device.id === gatewayRouter(site)?.id) {
    const port = wanPort(site) ?? '';
    if (site.wan.type === 'static') {
      const [address, prefix] = site.wan.address.split('/') as [string, string];
      expectAddress(port, address, Number(prefix));
      expectRoute('0.0.0.0', '0.0.0.0', site.wan.gateway);
    } else {
      const parsed = config.interfaces[port];
      const params = { device: host, port, expected: 'dhcp', actual: parsed?.address === undefined ? '-' : 'static' };
      if (parsed?.address !== 'dhcp') findings.push(finding('D03', 'address', 'error', params, device.id));
      else if (parsed.shutdown) findings.push(finding('D03', 'shutdown', 'error', params, device.id));
    }
  }
  if (site.transit && device.role !== 'access') {
    const { prefix } = parseSubnet(site.transit.subnet);
    const port = linksOf(site, device.id).find(({ link }) => link.type === 'routed')?.own.port ?? '';
    if (device.role === 'gateway') {
      expectAddress(port, site.transit.routerAddress, prefix);
      for (const zone of site.zones) {
        const subnet = parseSubnet(zone.subnet);
        expectRoute(formatIp(subnet.network), netmask(subnet.prefix), site.transit.switchAddress);
      }
    } else {
      expectAddress(port, site.transit.switchAddress, prefix);
      expectRoute('0.0.0.0', '0.0.0.0', site.transit.routerAddress);
    }
  }
  if (device.role === 'core' && !config.ipRouting) {
    findings.push(finding('D05', 'ipRouting', 'error', { device: host }, device.id));
  }
  const zone = managementZone(site);
  if (device.role === 'access' && zone && device.managementIp) {
    expectAddress(`Vlan${zone.vlan}`, device.managementIp, parseSubnet(zone.subnet).prefix);
    if (config.defaultGateway !== zone.gateway) {
      const params = { device: host, expected: zone.gateway, actual: config.defaultGateway ?? '-' };
      findings.push(finding('D04', 'defaultGateway', 'error', params, device.id));
    }
  }
  return findings;
}
