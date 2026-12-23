import { netmask, parseIp, parseSubnet } from '../ip';
import { gatewayRouter, linesOf, type Device, type ProjectFile, type Site } from '../model';
import type { ParsedConfig, ParsedOspf } from '../parse';
import type { DeviceStates } from './context';
import { finding, type Finding } from './findings';

/** True if a network command covers the subnet, so that OSPF tells the other routers about it. */
function isAdvertised(ospf: ParsedOspf, subnetText: string): boolean {
  const { network } = parseSubnet(subnetText);
  return ospf.networks.some(({ ip, wildcard, area }) => {
    const compare = ~parseIp(wildcard);
    return ['0', '0.0.0.0'].includes(area) && (network & compare) === (parseIp(ip) & compare);
  });
}

/** C15: a line to another site is wrong or OSPF does not announce all networks. */
export function checkOspf(project: ProjectFile, site: Site, device: Device, config: ParsedConfig): Finding[] {
  const lines = linesOf(project, site);
  if (lines.length === 0) return [];
  const findings: Finding[] = [];
  const params = { device: device.hostname };

  for (const { port = '', peer, address, prefix } of lines) {
    const parsed = config.interfaces[port];
    const expected = `${address} ${netmask(prefix)}`;
    const actual = typeof parsed?.address === 'object' ? `${parsed.address.ip} ${parsed.address.mask}` : '-';
    if (actual !== expected || parsed?.shutdown) {
      findings.push(finding('C15', 'line', 'error', { ...params, port, peer: peer.name, expected }, device.id));
    }
  }

  const { ospf } = config;
  if (!ospf) return [...findings, finding('C15', 'missing', 'error', params, device.id)];
  for (const { port = '', link } of lines) {
    if (ospf.passive[port] ?? ospf.passiveDefault) {
      findings.push(finding('C15', 'passive', 'error', { ...params, port }, device.id));
    }
    if (!isAdvertised(ospf, link.subnet)) {
      findings.push(finding('C15', 'notAdvertised', 'error', { ...params, subnet: link.subnet }, device.id));
    }
  }
  for (const zone of site.zones) {
    // Behind a layer 3 switch the zones are static routes. D04 checks that they exist.
    const announced = site.transit ? ospf.redistributeStatic : isAdvertised(ospf, zone.subnet);
    if (!announced) findings.push(finding('C15', 'notAdvertised', 'error', { ...params, subnet: zone.subnet }, device.id));
  }
  return findings;
}

/** C15: two routers with the same ID ignore each other. */
export function checkRouterIds(project: ProjectFile, states: DeviceStates): Finding[] {
  const known = new Map<string, string>();
  return project.sites.flatMap((site) => {
    const router = gatewayRouter(site);
    const id = router && states[router.id]?.config.ospf?.routerId;
    if (!router || !id) return [];
    const other = known.get(id);
    known.set(id, router.hostname);
    return other ? [finding('C15', 'sameId', 'error', { a: other, b: router.hostname, id })] : [];
  });
}
