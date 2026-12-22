import {
  contains,
  findFreeSubnet,
  firstHost,
  formatIp,
  formatSubnet,
  hostCount,
  lastHost,
  overlaps,
  parseSubnet,
  prefixForHosts,
  sizeOf,
  type Subnet,
} from '../ip';
import { managementZone, requiredHosts, type Site, type ZoneRole } from '../model';

/** Hosts that fit into a /24 next to the gateway. */
const MAX_HOSTS_READABLE = 253;

/** Suggests VLAN IDs in steps of ten, management gets 99. */
export function suggestVlan(site: Site, role: ZoneRole): number {
  const used = new Set([...site.zones.map((zone) => zone.vlan), site.vlans.native, site.vlans.parking]);
  if (role === 'management' && !used.has(99)) return 99;
  let vlan = 10;
  while (used.has(vlan)) vlan += 10;
  return vlan;
}

/** Suggests a subnet for every zone. Result: zone id to subnet. */
export function suggestSubnets(site: Site): Record<string, string> {
  const supernet = parseSubnet(site.addressing.supernet);
  const result: Record<string, string> = {};
  const taken: Subnet[] = [];
  const assign = (zoneId: string, subnet: Subnet) => {
    result[zoneId] = formatSubnet(subnet);
    taken.push(subnet);
  };

  if (site.addressing.mode === 'readable') {
    // The third octet equals the VLAN ID: VLAN 10 becomes 10.10.10.0/24.
    const base = supernet.network - (supernet.network % sizeOf(16));
    for (const zone of site.zones) {
      const subnet = { network: base + zone.vlan * 256, prefix: 24 };
      if (
        zone.vlan <= 255 &&
        requiredHosts(site, zone.id) <= MAX_HOSTS_READABLE &&
        contains(supernet, subnet) &&
        !taken.some((other) => overlaps(other, subnet))
      ) {
        assign(zone.id, subnet);
      }
    }
  }

  // Everything else, or all zones in compact mode: VLSM, largest subnet first.
  const remaining = site.zones
    .filter((zone) => result[zone.id] === undefined)
    .map((zone) => ({ id: zone.id, prefix: prefixForHosts(requiredHosts(site, zone.id) + 1) }))
    .sort((a, b) => a.prefix - b.prefix);
  for (const { id, prefix } of remaining) {
    // If nothing is free, suggest a subnet of the right size anyway. Check P01 then reports the problem.
    const fallback = { network: supernet.network - (supernet.network % sizeOf(prefix)), prefix };
    assign(id, findFreeSubnet(supernet, prefix, taken) ?? fallback);
  }
  return result;
}

/** Gateway and DHCP range of a subnet. .2 to .50 stay free for static addresses, less in small subnets. */
export function suggestHostAddresses(subnetText: string): { gateway: string; start: string; end: string } {
  const subnet = parseSubnet(subnetText);
  const staticPart = Math.min(50, Math.floor((sizeOf(subnet.prefix) * 50) / 256));
  return {
    gateway: formatIp(firstHost(subnet)),
    start: formatIp(subnet.network + Math.max(staticPart, 1) + 1),
    end: formatIp(lastHost(subnet)),
  };
}

/** Management addresses for the layer 2 switches, starting at .11 if the subnet is large enough. */
export function suggestManagementIps(site: Site): Record<string, string> {
  const zone = managementZone(site);
  if (!zone) return {};
  const subnet = parseSubnet(zone.subnet);
  const switches = site.devices.filter((device) => device.role === 'access');
  const offset = hostCount(subnet.prefix) >= 10 + switches.length ? 11 : 2;
  return Object.fromEntries(
    switches.map((device, index) => [device.id, formatIp(subnet.network + offset + index)]),
  );
}

/** A /30 at the end of the address range for the link between router and layer 3 switch. */
export function suggestTransit(site: Site): Site['transit'] {
  if (!site.devices.some((device) => device.role === 'core')) return undefined;
  const supernet = parseSubnet(site.addressing.supernet);
  const taken = site.zones.map((zone) => parseSubnet(zone.subnet));
  const subnet = findFreeSubnet(supernet, 30, taken, 'end') ?? { network: supernet.network, prefix: 30 };
  return transitIn(formatSubnet(subnet));
}

/** The router gets the first address of the transit network, the switch the last one. */
export function transitIn(subnetText: string): NonNullable<Site['transit']> {
  const subnet = parseSubnet(subnetText);
  return {
    subnet: subnetText,
    routerAddress: formatIp(firstHost(subnet)),
    switchAddress: formatIp(lastHost(subnet)),
  };
}
