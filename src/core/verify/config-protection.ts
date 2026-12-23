import { assignedPorts, linksOf, portLimit, type Device, type Site } from '../model';
import type { ParsedConfig } from '../parse';
import { finding, type Finding } from './findings';

const portsOfZones = (site: Site, device: Device) =>
  site.portAssignments
    .filter((assignment) => assignment.device === device.id)
    .flatMap((assignment) => {
      const zone = site.zones.find((candidate) => candidate.id === assignment.zone)!;
      return assignedPorts(assignment).map((port) => ({ port, zone }));
    });

/** C11: port security is missing or allows a different number of devices than planned. */
export function checkPortSecurity(site: Site, device: Device, config: ParsedConfig): Finding[] {
  if (!site.portSecurity || device.role === 'gateway') return [];
  const findings: Finding[] = [];
  const ports = portsOfZones(site, device);
  const open = ports.filter(({ port }) => !config.interfaces[port]?.portSecurity).map(({ port }) => port);
  if (open.length > 0) {
    findings.push(finding('C11', 'off', 'error', { device: device.hostname, ports: open.join(', ') }, device.id));
  }
  for (const { port, zone } of ports) {
    const parsed = config.interfaces[port];
    const actual = parsed?.portSecurityMaximum ?? 1;
    const expected = portLimit(zone);
    if (!parsed?.portSecurity || actual === expected) continue;
    const params = { device: device.hostname, port, zone: zone.name, actual, expected };
    findings.push(finding('C11', 'limit', actual < expected ? 'error' : 'warning', params, device.id));
  }
  return findings;
}

/** C12: a foreign DHCP server is not blocked, or the real one is. */
export function checkDhcpSnooping(site: Site, device: Device, config: ParsedConfig): Finding[] {
  if (!site.dhcpSnooping || device.role === 'gateway' || site.zones.length === 0) return [];
  const { enabled, vlans, option82 } = config.dhcpSnooping;
  const params = { device: device.hostname };
  if (!enabled) return [finding('C12', 'off', 'error', params, device.id)];

  const findings: Finding[] = [];
  const missing = site.zones.map((zone) => zone.vlan).filter((vlan) => !vlans.includes(vlan));
  if (missing.length > 0) {
    findings.push(finding('C12', 'vlans', 'error', { ...params, vlans: missing.join(',') }, device.id));
  }
  for (const { link, own } of linksOf(site, device.id)) {
    if (link.type !== 'trunk') continue;
    // In an EtherChannel the setting of the port channel counts.
    const group = config.interfaces[own.port]?.channelGroup?.number;
    const port = group === undefined ? own.port : `Port-channel${group}`;
    if (!config.interfaces[port]?.dhcpSnoopingTrust && !findings.some(({ params: { port: known } }) => known === port)) {
      findings.push(finding('C12', 'trunk', 'error', { ...params, port }, device.id));
    }
  }
  const trusted = portsOfZones(site, device)
    .map(({ port }) => port)
    .filter((port) => config.interfaces[port]?.dhcpSnoopingTrust);
  if (trusted.length > 0) {
    findings.push(finding('C12', 'openPort', 'error', { ...params, ports: trusted.join(', ') }, device.id));
  }
  if (option82) findings.push(finding('C12', 'option82', 'warning', params, device.id));
  return findings;
}
