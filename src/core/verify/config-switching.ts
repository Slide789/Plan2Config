import { deviceOf, linksOf, type Device, type Link, type PortRef, type Site } from '../model';
import type { ParsedConfig } from '../parse';
import type { DeviceState, DeviceStates } from './context';
import { finding, type Finding } from './findings';

const trunkLinks = (site: Site): Link[] => site.links.filter((link) => link.type === 'trunk');

/** C01: a VLAN is missing on a trunk. Missing router subinterfaces are reported by C04. */
export function checkTrunks(site: Site, states: DeviceStates): Finding[] {
  const zoneVlans = site.zones.map((zone) => zone.vlan);
  return trunkLinks(site)
    .flatMap(({ a, b }) => [a, b])
    .flatMap(({ device: id, port }) => {
      const device = deviceOf(site, id);
      const state = states[id];
      if (!state || device.role === 'gateway') return [];
      const parsed = state.config.interfaces[port];
      const params = { device: device.hostname, port };
      if (parsed?.mode !== 'trunk') return [finding('C01', 'notTrunk', 'error', params, id)];
      const { allowedVlans } = parsed;
      const missing = allowedVlans ? zoneVlans.filter((vlan) => !allowedVlans.includes(vlan)) : [];
      return missing.length > 0
        ? [finding('C01', 'missing', 'error', { ...params, vlans: missing.join(', ') }, id)]
        : [];
    });
}

/** C02: a VLAN is used on a port but does not exist on the switch. */
export function checkVlansExist(site: Site, device: Device, { config, vlans }: DeviceState): Finding[] {
  if (device.role === 'gateway') return [];
  if (!vlans) return [finding('C02', 'notCheckable', 'hint', { device: device.hostname }, device.id)];

  const used = new Set<number>();
  for (const { name, mode, accessVlan, nativeVlan } of Object.values(config.interfaces)) {
    if (mode !== 'trunk' && accessVlan) used.add(accessVlan);
    if (mode === 'trunk' && nativeVlan) used.add(nativeVlan);
    const svi = /^Vlan(\d+)$/.exec(name)?.[1];
    if (svi) used.add(Number(svi));
  }
  // A switch only forwards a VLAN on a trunk if the VLAN exists there.
  if (linksOf(site, device.id).some(({ link }) => link.type === 'trunk')) {
    for (const zone of site.zones) used.add(zone.vlan);
  }
  used.delete(1); // always exists
  return [...used]
    .filter((vlan) => vlans[vlan] === undefined)
    .sort((x, y) => x - y)
    .map((vlan) => finding('C02', 'missing', 'error', { device: device.hostname, vlan }, device.id));
}

function nativeVlanOf(device: Device, config: ParsedConfig, port: string): number | undefined {
  if (device.role !== 'gateway') {
    const parsed = config.interfaces[port];
    return parsed?.mode === 'trunk' ? (parsed.nativeVlan ?? 1) : undefined;
  }
  const native = Object.values(config.interfaces).find(
    ({ name, encapsulation }) => name.startsWith(`${port}.`) && encapsulation?.native,
  );
  return native?.encapsulation?.vlan ?? 1;
}

/** C03: the native VLAN differs between both ends of a trunk. */
export function checkNativeVlans(site: Site, states: DeviceStates): Finding[] {
  return trunkLinks(site).flatMap(({ a, b }) => {
    const read = ({ device: id, port }: PortRef) => {
      const device = deviceOf(site, id);
      const state = states[id];
      return { device, port, vlan: state && nativeVlanOf(device, state.config, port) };
    };
    const [first, second] = [read(a), read(b)];
    if (first.vlan !== undefined && second.vlan !== undefined) {
      if (first.vlan === second.vlan) return [];
      return [
        finding('C03', 'mismatch', 'error', {
          a: first.device.hostname,
          vlanA: first.vlan,
          b: second.device.hostname,
          vlanB: second.vlan,
        }),
      ];
    }
    // Only one end is known: compare it with the plan.
    const known = first.vlan === undefined ? second : first;
    if (known.vlan === undefined || known.vlan === site.vlans.native) return [];
    return [
      finding(
        'C03',
        'notPlanned',
        'warning',
        { device: known.device.hostname, port: known.port, vlan: known.vlan, expected: site.vlans.native },
        known.device.id,
      ),
    ];
  });
}
