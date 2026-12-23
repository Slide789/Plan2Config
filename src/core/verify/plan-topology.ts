import { contains, parseSubnet, sizeOf } from '../ip';
import {
  assignedPorts,
  deviceOf,
  gatewayRouter,
  linesOf,
  linksOf,
  linkTypeBetween,
  portLimit,
  routingDevice,
  wanPort,
  type ProjectFile,
  type Site,
} from '../model';
import { portsOf, profileOf } from '../profiles';
import { finding, type Finding } from './findings';

/** P05: more connections planned than ports available. */
function checkPortCount(site: Site): Finding[] {
  const switches = site.devices.filter((device) => device.role !== 'gateway');
  const available = switches.reduce((sum, device) => {
    const linked = new Set(linksOf(site, device.id).map(({ own }) => own.port));
    const ports = portsOf(profileOf(device)).filter((port) => port.use === 'access' && !linked.has(port.name));
    return sum + ports.length;
  }, 0);
  const planned = site.zones.reduce((sum, zone) => sum + zone.wiredPorts, 0);
  if (planned > available) return [finding('P05', 'notEnoughPorts', 'error', { planned, available })];

  return site.zones.flatMap((zone) => {
    const assigned = site.portAssignments
      .filter((assignment) => assignment.zone === zone.id)
      .reduce((sum, assignment) => sum + assignedPorts(assignment).length, 0);
    return assigned < zone.wiredPorts
      ? [finding('P05', 'zoneShort', 'warning', { zone: zone.name, planned: zone.wiredPorts, assigned })]
      : [];
  });
}

/** P08: port security would lock out planned devices. */
function checkPortLimits(site: Site): Finding[] {
  if (!site.portSecurity) return [];
  return site.zones.flatMap((zone) => {
    const limit = portLimit(zone);
    return zone.wiredPorts > 0 && limit * zone.wiredPorts < zone.hosts
      ? [finding('P08', 'limitTooLow', 'warning', { zone: zone.name, limit, ports: zone.wiredPorts, hosts: zone.hosts })]
      : [];
  });
}

/** P06: no device can route between the VLANs, or a switch cannot reach it. */
function checkRouting(site: Site): Finding[] {
  const router = gatewayRouter(site);
  if (!router) {
    const variant = routingDevice(site) ? 'noInternetRouter' : 'noRoutingDevice';
    return [finding('P06', variant, 'error')];
  }
  const findings: Finding[] = [];
  const routers = site.devices.filter((device) => device.role === 'gateway');
  if (routers.length > 1) findings.push(finding('P06', 'multipleRouters', 'error', { count: routers.length }));
  if (!site.devices.some((device) => device.role !== 'gateway')) findings.push(finding('P06', 'noSwitch', 'error'));

  const reached = new Set([router.id]);
  const queue = [router.id];
  while (queue.length > 0) {
    for (const { peer } of linksOf(site, queue.shift()!)) {
      if (!reached.has(peer.device)) {
        reached.add(peer.device);
        queue.push(peer.device);
      }
    }
  }
  for (const device of site.devices) {
    if (!reached.has(device.id) && device.role !== 'gateway') {
      findings.push(finding('P06', 'unconnected', 'error', { device: device.hostname }, device.id));
    }
  }

  const uplinks = linksOf(site, router.id);
  if (uplinks.length > 1) {
    findings.push(finding('P06', 'multipleRouterLinks', 'error', { device: router.hostname }, router.id));
  }
  const core = site.devices.find((device) => device.role === 'core');
  const coreLink = uplinks.find(({ peer }) => peer.device === core?.id);
  if (core && reached.has(core.id) && (!coreLink || !site.transit)) {
    findings.push(
      finding('P06', 'coreNotAtRouter', 'error', { device: core.hostname, router: router.hostname }, core.id),
    );
  }
  for (const link of site.links) {
    const a = deviceOf(site, link.a.device);
    const b = deviceOf(site, link.b.device);
    if (link.type !== linkTypeBetween(a, b)) {
      findings.push(finding('P06', 'wrongLinkType', 'error', { a: a.hostname, b: b.hostname }));
    }
  }
  return findings;
}

/** P07: a port is used twice or does not exist on this model. */
function checkPorts(project: ProjectFile, site: Site): Finding[] {
  const findings: Finding[] = [];
  for (const device of site.devices) {
    const uses = [
      ...linksOf(site, device.id).map(({ own }) => own.port),
      ...site.portAssignments.filter((assignment) => assignment.device === device.id).flatMap(assignedPorts),
    ];
    if (device.id === gatewayRouter(site)?.id) {
      const port = wanPort(site);
      uses.push(...linesOf(project, site).flatMap((line) => line.port ?? []));
      if (port) uses.push(port);
      else findings.push(finding('P07', 'noWanPort', 'error', { device: device.hostname }, device.id));
    }
    const ports = new Map(portsOf(profileOf(device)).map((port) => [port.name, port]));
    for (const name of new Set(uses)) {
      const params = { device: device.hostname, port: name };
      const port = ports.get(name);
      if (!port) findings.push(finding('P07', 'unknownPort', 'error', params, device.id));
      else if (port.requiresModule) findings.push(finding('P07', 'needsModule', 'hint', params, device.id));
      if (uses.filter((use) => use === name).length > 1) {
        findings.push(finding('P07', 'usedTwice', 'error', params, device.id));
      }
    }
  }
  return findings;
}

/** Explains why a zone does not follow the readable numbering. */
function checkReadability(site: Site): Finding[] {
  if (site.addressing.mode !== 'readable') return [];
  const supernet = parseSubnet(site.addressing.supernet);
  return site.zones.flatMap((zone) => {
    const subnet = parseSubnet(zone.subnet);
    const matches = subnet.prefix === 24 && Math.floor(subnet.network / sizeOf(24)) % 256 === zone.vlan;
    return matches || !contains(supernet, subnet)
      ? []
      : [finding('P01', 'notReadable', 'hint', { zone: zone.name, subnet: zone.subnet, vlan: zone.vlan })];
  });
}

export const checkTopology = (project: ProjectFile, site: Site): Finding[] => [
  ...checkReadability(site),
  ...checkPortCount(site),
  ...checkRouting(site),
  ...checkPorts(project, site),
  ...checkPortLimits(site),
];
