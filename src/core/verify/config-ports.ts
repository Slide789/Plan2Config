import { assignedPorts, linksOf, type Device, type Site } from '../model';
import type { ParsedConfig } from '../parse';
import { portsOf, profileOf } from '../profiles';
import { finding, type Finding } from './findings';

/** D02: an access port differs from the plan or an unused port is open. */
export function checkAccessPorts(site: Site, device: Device, config: ParsedConfig): Finding[] {
  if (device.role === 'gateway') return [];
  const findings: Finding[] = [];
  const used = new Set(linksOf(site, device.id).map(({ own }) => own.port));

  for (const assignment of site.portAssignments.filter((candidate) => candidate.device === device.id)) {
    const zone = site.zones.find((candidate) => candidate.id === assignment.zone)!;
    for (const port of assignedPorts(assignment)) {
      used.add(port);
      const parsed = config.interfaces[port];
      const params = { device: device.hostname, port, zone: zone.name, expected: zone.vlan };
      if (parsed?.mode === 'trunk') findings.push(finding('D02', 'notAccess', 'error', params, device.id));
      else if ((parsed?.accessVlan ?? 1) !== zone.vlan) {
        const actual = parsed?.accessVlan ?? 1;
        findings.push(finding('D02', 'wrongVlan', 'error', { ...params, actual }, device.id));
      } else if (parsed?.shutdown) findings.push(finding('D02', 'shutdown', 'warning', params, device.id));
    }
  }

  const open = portsOf(profileOf(device))
    .map(({ name }) => name)
    .filter((name) => !used.has(name) && !config.interfaces[name]?.shutdown);
  if (open.length > 0) {
    const params = { device: device.hostname, ports: open.join(', ') };
    findings.push(finding('D02', 'unusedOpen', 'warning', params, device.id));
  }
  return findings;
}
