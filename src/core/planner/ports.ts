import {
  assignedPorts,
  bundlesOf,
  deviceOf,
  linksOf,
  linkTypeBetween,
  wanPort,
  type Device,
  type Link,
  type PortAssignment,
  type Site,
} from '../model';
import { portsOf, profileOf, type Port } from '../profiles';

const isGigabit = (port: Port) => port.prefix.startsWith('Gigabit') && !port.requiresModule;
const isFast = (port: Port) => port.prefix.startsWith('Fast');

/** The Catalyst 2950 and 2960 support 6 port channels, larger switches more. */
const MAX_BUNDLES = 6;

/**
 * Ports for links between devices, best first: built-in uplink ports, then
 * access ports from the end, so that the users keep a block starting at port 1.
 * Slots that need an extra module come last.
 */
function linkCandidates(device: Device): Port[] {
  const ports = portsOf(profileOf(device));
  const builtIn = ports.filter((port) => !port.requiresModule);
  const slots = ports.filter((port) => port.requiresModule);
  if (device.role === 'gateway') return [...builtIn.slice(1), builtIn[0]!, ...slots]; // the first port is for the provider
  return [
    ...builtIn.filter((port) => port.use === 'uplink'),
    ...builtIn.filter((port) => port.use === 'access').reverse(),
    ...slots,
  ];
}

/**
 * Connects the first switch to the router and every further switch to an earlier
 * one, with two bundled cables if the plan asks for it.
 */
export function suggestLinks(site: Site): Link[] {
  const links: Link[] = [];
  const free = new Map(site.devices.map((device) => [device.id, linkCandidates(device)]));
  const connect = (upper: Device, lower: Device, usable: (port: Port) => boolean = () => true): boolean => {
    const upperPorts = free.get(upper.id)!;
    const lowerPorts = free.get(lower.id)!;
    const upperPort = upperPorts.find(usable);
    const [lowerPort] = lowerPorts;
    if (!upperPort || !lowerPort) return false;
    upperPorts.splice(upperPorts.indexOf(upperPort), 1);
    lowerPorts.shift();
    links.push({
      type: linkTypeBetween(upper, lower),
      a: { device: upper.id, port: upperPort.name },
      b: { device: lower.id, port: lowerPort.name },
    });
    return true;
  };

  /** Both cables of a bundle need the same speed at both ends. */
  const connectTwice = (upper: Device, lower: Device, speed: (port: Port) => boolean): boolean => {
    const pairs = [upper, lower].map((device) => free.get(device.id)!.filter(speed).slice(0, 2));
    if (pairs.some((ports) => ports.length < 2) || bundlesOf({ ...site, links }, upper.id).length >= MAX_BUNDLES) {
      return false;
    }
    const bundle = Math.max(0, ...links.map((link) => link.bundle ?? 0)) + 1;
    const [upperPorts, lowerPorts] = pairs as [Port[], Port[]];
    upperPorts.forEach((port, index) =>
      links.push({
        type: 'trunk',
        a: { device: upper.id, port: port.name },
        b: { device: lower.id, port: lowerPorts[index]!.name },
        bundle,
      }),
    );
    [upper, lower].forEach((device, index) =>
      free.set(device.id, free.get(device.id)!.filter((port) => !pairs[index]!.includes(port))),
    );
    return true;
  };

  const router = site.devices.find((device) => device.role === 'gateway');
  const switches = [
    ...site.devices.filter((device) => device.role === 'core'),
    ...site.devices.filter((device) => device.role === 'access'),
  ];
  switches.forEach((device, index) => {
    if (index === 0) {
      if (router) connect(router, device);
      return;
    }
    const earlier = switches.slice(0, index);
    if (
      site.doubleLinks &&
      [isGigabit, isFast].some((speed) => earlier.some((upper) => connectTwice(upper, device, speed)))
    ) {
      return;
    }
    // Prefer gigabit, even if that means a chain of switches.
    if (!earlier.some((upper) => connect(upper, device, isGigabit))) {
      earlier.some((upper) => connect(upper, device));
    }
  });
  return links;
}

/** Links two devices over their best free ports. Undefined if one of them has no free port. */
export function connectDevices(site: Site, upperId: string, lowerId: string): Link | undefined {
  const [a, b] = [upperId, lowerId].map((id) => {
    const device = deviceOf(site, id);
    const used = new Set([
      ...linksOf(site, id).map(({ own }) => own.port),
      ...site.portAssignments.filter((assignment) => assignment.device === id).flatMap(assignedPorts),
    ]);
    if (device.role === 'gateway') used.add(wanPort(site) ?? '');
    return { device, port: linkCandidates(device).find((port) => !used.has(port.name))?.name };
  });
  if (!a?.port || !b?.port || a.device.id === b.device.id) return undefined;
  return {
    type: linkTypeBetween(a.device, b.device),
    a: { device: a.device.id, port: a.port },
    b: { device: b.device.id, port: b.port },
  };
}

/** Access ports without a link, layer 2 switches first. */
export function freeAccessPorts(site: Site): { device: Device; ports: Port[] }[] {
  const switches = [
    ...site.devices.filter((device) => device.role === 'access'),
    ...site.devices.filter((device) => device.role === 'core'),
  ];
  return switches.map((device) => {
    const linked = new Set(linksOf(site, device.id).map(({ own }) => own.port));
    return {
      device,
      ports: portsOf(profileOf(device)).filter((port) => port.use === 'access' && !linked.has(port.name)),
    };
  });
}

/** Fills the access ports zone by zone. */
export function suggestPortAssignments(site: Site): PortAssignment[] {
  const pool = freeAccessPorts(site).flatMap(({ device, ports }) => ports.map((port) => ({ device: device.id, port })));
  const assignments: PortAssignment[] = [];
  for (const zone of site.zones) {
    for (const { device, port } of pool.splice(0, zone.wiredPorts)) {
      const last = assignments.at(-1);
      if (
        last?.zone === zone.id &&
        last.device === device &&
        last.prefix === port.prefix &&
        last.to === port.number - 1
      ) {
        last.to = port.number;
      } else {
        assignments.push({ device, prefix: port.prefix, from: port.number, to: port.number, zone: zone.id });
      }
    }
  }
  return assignments;
}

