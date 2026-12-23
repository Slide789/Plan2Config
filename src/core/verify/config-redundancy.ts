import { assignedPorts, bundlesOf, deviceOf, rootCandidates, type Device, type Site } from '../model';
import type { ParsedConfig } from '../parse';
import type { DeviceStates } from './context';
import { finding, type Finding } from './findings';

/** Two ends form an LACP bundle if both speak LACP and at least one of them starts. */
const formsBundle = (a: string, b: string): boolean =>
  [a, b].every((mode) => mode === 'active' || mode === 'passive') && [a, b].includes('active');

/** C13: cables that belong together are not bundled, or the port channel does not carry all VLANs. */
export function checkBundles(site: Site, states: DeviceStates): Finding[] {
  const findings: Finding[] = [];
  /** Mode of every end, key: number of the bundle. */
  const ends = new Map<number, { device: Device; mode: string }[]>();

  for (const device of site.devices) {
    const config = states[device.id]?.config;
    if (!config) continue;
    for (const { id, ports } of bundlesOf(site, device.id)) {
      const params = { device: device.hostname, ports: ports.join(', ') };
      const groups = ports.map((port) => config.interfaces[port]?.channelGroup);
      const [first] = groups;
      if (!first || groups.some((group) => group?.number !== first.number || group.mode !== first.mode)) {
        findings.push(finding('C13', 'notBundled', 'error', params, device.id));
        continue;
      }
      ends.set(id, [...(ends.get(id) ?? []), { device, mode: first.mode }]);
      const channel = config.interfaces[`Port-channel${first.number}`];
      const carriesAll = site.zones.every(({ vlan }) => channel?.allowedVlans?.includes(vlan) ?? true);
      if (channel?.mode !== 'trunk' || (channel.nativeVlan ?? 1) !== site.vlans.native || !carriesAll) {
        const port = `Port-channel${first.number}`;
        findings.push(finding('C13', 'portChannel', 'error', { device: device.hostname, port }, device.id));
      }
    }
  }
  for (const [a, b] of ends.values()) {
    if (a && b && !formsBundle(a.mode, b.mode)) {
      const params = { a: a.device.hostname, modeA: a.mode, b: b.device.hostname, modeB: b.mode };
      findings.push(finding('C13', 'modes', 'error', params));
    }
  }
  return findings;
}

const DEFAULT_PRIORITY = 32768;
const ROOT_PRIORITY = 24576;

/** C14: spanning tree is slow, has the wrong centre or treats PCs like switches. */
export function checkSpanningTree(site: Site, device: Device, config: ParsedConfig): Finding[] {
  if (!site.spanningTree || device.role === 'gateway') return [];
  const findings: Finding[] = [];
  const params = { device: device.hostname };
  const { mode, priorities } = config.spanningTree;
  if (mode !== 'rapid-pvst') findings.push(finding('C14', 'mode', 'warning', params, device.id));

  const root = rootCandidates(site)[0]!;
  const isRoot = device.id === root.id;
  const wrong = site.zones
    .map((zone) => zone.vlan)
    .filter((vlan) => (priorities[vlan] ?? DEFAULT_PRIORITY) <= ROOT_PRIORITY !== isRoot);
  if (wrong.length > 0) {
    const details = { ...params, vlans: wrong.join(','), root: deviceOf(site, root.id).hostname };
    findings.push(finding('C14', isRoot ? 'notRoot' : 'wrongRoot', 'warning', details, device.id));
  }

  const ports = site.portAssignments.filter((assignment) => assignment.device === device.id).flatMap(assignedPorts);
  for (const setting of ['portfast', 'bpduGuard'] as const) {
    const missing = ports.filter((port) => !config.interfaces[port]?.[setting]);
    if (missing.length > 0) {
      findings.push(finding('C14', setting, 'warning', { ...params, ports: missing.join(', ') }, device.id));
    }
  }
  return findings;
}
