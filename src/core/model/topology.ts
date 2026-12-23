import { portsOf, profileOf } from '../profiles';
import type { Device, Link, PortAssignment, PortRef, Site } from './schema';

export const gatewayRouter = (site: Site): Device | undefined =>
  site.devices.find((device) => device.role === 'gateway');

/** The device that routes between the VLANs: the layer 3 switch if there is one, otherwise the router. */
export const routingDevice = (site: Site): Device | undefined =>
  site.devices.find((device) => device.role === 'core') ?? gatewayRouter(site);

/** True if devices in one zone may open connections to devices in the other one. */
export const mayConnect = (site: Site, from: string, to: string): boolean =>
  site.access.some(
    (rule) => (rule.from === from && rule.to === to) || (rule.mode === 'both' && rule.from === to && rule.to === from),
  );

export const linksOf = (site: Site, deviceId: string): { link: Link; own: PortRef; peer: PortRef }[] =>
  site.links.flatMap((link) => {
    if (link.a.device === deviceId) return [{ link, own: link.a, peer: link.b }];
    if (link.b.device === deviceId) return [{ link, own: link.b, peer: link.a }];
    return [];
  });

export interface Bundle {
  id: number;
  /** Number of the port channel on this device. Both ends may use different numbers. */
  channel: number;
  ports: string[];
  /** Device at the other end. */
  peer: string;
}

/** The EtherChannels of a device, numbered from 1. */
export function bundlesOf(site: Site, deviceId: string): Bundle[] {
  const bundles: Bundle[] = [];
  for (const { link, own, peer } of linksOf(site, deviceId)) {
    if (link.bundle === undefined) continue;
    const known = bundles.find(({ id }) => id === link.bundle);
    if (known) known.ports.push(own.port);
    else bundles.push({ id: link.bundle, channel: bundles.length + 1, ports: [own.port], peer: peer.device });
  }
  return bundles;
}

/**
 * Switches in the order in which they should become the centre of the spanning
 * tree: the layer 3 switch or the switch at the router first.
 */
export function rootCandidates(site: Site): Device[] {
  const router = gatewayRouter(site);
  const atRouter = router ? linksOf(site, router.id).map(({ peer }) => peer.device) : [];
  const rank = (device: Device) => (device.role === 'core' ? 0 : atRouter.includes(device.id) ? 1 : 2);
  return site.devices.filter((device) => device.role !== 'gateway').sort((a, b) => rank(a) - rank(b));
}

/** Router port to the provider: the configured one, otherwise the first port without a link. */
export function wanPort(site: Site): string | undefined {
  if (site.wan.port) return site.wan.port;
  const router = gatewayRouter(site);
  if (!router) return undefined;
  const linked = new Set(linksOf(site, router.id).map(({ own }) => own.port));
  return portsOf(profileOf(router)).find((port) => !linked.has(port.name))?.name;
}

export const assignedPorts = ({ prefix, from, to }: PortAssignment): string[] =>
  Array.from({ length: to - from + 1 }, (_, index) => `${prefix}${from + index}`);

/** A link between router and layer 3 switch is routed, every other link is a trunk. */
export function linkTypeBetween(a: Device, b: Device): Link['type'] {
  const roles = [a.role, b.role];
  return roles.includes('gateway') && roles.includes('core') ? 'routed' : 'trunk';
}

export function deviceOf(site: Site, id: string): Device {
  const device = site.devices.find((candidate) => candidate.id === id);
  if (!device) throw new Error(`Unknown device: ${id}`);
  return device;
}
