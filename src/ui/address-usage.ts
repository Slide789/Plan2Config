import { firstHost, formatIp, hostCount, lastHost, parseSubnet } from '../core/ip';
import { requiredHosts, type Site, type Zone } from '../core/model';

/** Planned devices with reserve compared with the addresses of the subnet, both without the gateway. */
export function addressUsage(site: Site, zone: Zone): { used: number; total: number } {
  return { used: requiredHosts(site, zone.id), total: hostCount(parseSubnet(zone.subnet).prefix) - 1 };
}

export function addressRange(zone: Zone): string {
  const subnet = parseSubnet(zone.subnet);
  return `${formatIp(firstHost(subnet))} – ${formatIp(lastHost(subnet))}`;
}
