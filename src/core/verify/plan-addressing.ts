import { contains, hostCount, isHostOf, overlaps, parseInterfaceAddress, parseIp, parseSubnet } from '../ip';
import { requiredHosts, type Site } from '../model';
import { finding, type Finding } from './findings';

/** P01: subnets overlap or lie outside the address range. */
function checkSubnets(site: Site): Finding[] {
  const findings: Finding[] = [];
  const supernet = parseSubnet(site.addressing.supernet);
  site.zones.forEach((zone, index) => {
    const subnet = parseSubnet(zone.subnet);
    if (!contains(supernet, subnet)) {
      findings.push(
        finding('P01', 'outside', 'error', {
          zone: zone.name,
          subnet: zone.subnet,
          supernet: site.addressing.supernet,
        }),
      );
    }
    for (const other of site.zones.slice(index + 1)) {
      if (overlaps(subnet, parseSubnet(other.subnet))) {
        findings.push(
          finding('P01', 'overlap', 'error', {
            zone: zone.name,
            subnet: zone.subnet,
            other: other.name,
            otherSubnet: other.subnet,
          }),
        );
      }
    }
  });
  if (site.transit) {
    const transit = parseSubnet(site.transit.subnet);
    if (!contains(supernet, transit) || site.zones.some((zone) => overlaps(transit, parseSubnet(zone.subnet)))) {
      findings.push(
        finding('P01', 'transit', 'error', { subnet: site.transit.subnet, supernet: site.addressing.supernet }),
      );
    }
  }
  return findings;
}

/** P02: the subnet is too small for the hosts plus reserve. */
function checkSizes(site: Site): Finding[] {
  return site.zones.flatMap((zone) => {
    const available = hostCount(parseSubnet(zone.subnet).prefix) - 1; // one address is the gateway
    const required = requiredHosts(site, zone.id);
    const params = { zone: zone.name, subnet: zone.subnet, required, available };
    if (available < required) return [finding('P02', 'tooSmall', 'error', params)];
    if (zone.dhcp.enabled) {
      const leases = parseIp(zone.dhcp.end) - parseIp(zone.dhcp.start) + 1;
      if (leases > 0 && leases < zone.hosts) {
        return [finding('P02', 'poolTooSmall', 'warning', { zone: zone.name, leases, hosts: zone.hosts })];
      }
    }
    return [];
  });
}

/** P03: gateway or DHCP range is not inside the subnet. */
function checkGateways(site: Site): Finding[] {
  const findings: Finding[] = [];
  for (const zone of site.zones) {
    const subnet = parseSubnet(zone.subnet);
    const gateway = parseIp(zone.gateway);
    if (!isHostOf(gateway, subnet)) {
      findings.push(
        finding('P03', 'gateway', 'error', { zone: zone.name, gateway: zone.gateway, subnet: zone.subnet }),
      );
    }
    if (!zone.dhcp.enabled) continue;
    const start = parseIp(zone.dhcp.start);
    const end = parseIp(zone.dhcp.end);
    const params = { zone: zone.name, start: zone.dhcp.start, end: zone.dhcp.end, subnet: zone.subnet };
    if (!isHostOf(start, subnet) || !isHostOf(end, subnet)) {
      findings.push(finding('P03', 'dhcpRange', 'error', params));
    } else if (start > end) {
      findings.push(finding('P03', 'dhcpOrder', 'error', params));
    } else if (gateway >= start && gateway <= end) {
      findings.push(finding('P03', 'gatewayInPool', 'warning', { ...params, gateway: zone.gateway }));
    }
  }
  if (site.wan.type === 'static') {
    const { address, subnet } = parseInterfaceAddress(site.wan.address);
    const gateway = parseIp(site.wan.gateway);
    if (!isHostOf(address, subnet) || !isHostOf(gateway, subnet) || address === gateway) {
      findings.push(finding('P03', 'wanGateway', 'error', { address: site.wan.address, gateway: site.wan.gateway }));
    }
  }
  if (site.transit) {
    const subnet = parseSubnet(site.transit.subnet);
    const router = parseIp(site.transit.routerAddress);
    const layer3Switch = parseIp(site.transit.switchAddress);
    if (!isHostOf(router, subnet) || !isHostOf(layer3Switch, subnet) || router === layer3Switch) {
      findings.push(finding('P03', 'transitAddress', 'error', { subnet: site.transit.subnet }));
    }
  }
  return findings;
}

/** P04: VLAN ID is used twice or reserved. */
function checkVlans(site: Site): Finding[] {
  const findings: Finding[] = [];
  const { native, parking } = site.vlans;
  site.zones.forEach((zone, index) => {
    const params = { zone: zone.name, vlan: zone.vlan };
    if (zone.vlan === 1) findings.push(finding('P04', 'defaultVlan', 'error', params));
    if (zone.vlan >= 1002 && zone.vlan <= 1005) findings.push(finding('P04', 'reserved', 'error', params));
    if (zone.vlan === native || zone.vlan === parking) {
      findings.push(finding('P04', 'infrastructure', 'error', params));
    }
    for (const other of site.zones.slice(index + 1)) {
      if (other.vlan === zone.vlan) {
        findings.push(finding('P04', 'duplicate', 'error', { ...params, other: other.name }));
      }
    }
  });
  const unusable = (vlan: number) => vlan === 1 || (vlan >= 1002 && vlan <= 1005);
  for (const [zone, vlan] of [
    ['NATIVE', native],
    ['PARKING', parking],
  ] as const) {
    if (unusable(vlan)) findings.push(finding('P04', 'reserved', 'error', { zone, vlan }));
  }
  if (native === parking) {
    findings.push(finding('P04', 'duplicate', 'error', { zone: 'NATIVE', other: 'PARKING', vlan: native }));
  }
  return findings;
}

export const checkAddressing = (site: Site): Finding[] => [
  ...checkSubnets(site),
  ...checkSizes(site),
  ...checkGateways(site),
  ...checkVlans(site),
];
