import {
  assignedPorts,
  deviceOf,
  type AccessRule,
  type Device,
  type ProjectFile,
  type Site,
  type Zone,
  type ZoneRole,
} from '../model';
import { findProfile, portsOf, profileOf, PROFILES } from '../profiles';
import {
  suggestHostAddresses,
  suggestManagementIps,
  suggestSubnets,
  suggestTransit,
  suggestVlan,
} from './addressing';
import { suggestLinks, suggestPortAssignments } from './ports';

export * from './addressing';
export * from './ports';
export * from './sites';

const DEFAULT_DNS = ['9.9.9.9'];

export interface ZoneInput {
  name: string;
  role: ZoneRole;
  hosts: number;
  wiredPorts: number;
  reservePercent?: number;
  vlan?: number;
  internet?: boolean;
}

export interface PlanInput {
  name: string;
  domain: string;
  supernet: string;
  mode?: Site['addressing']['mode'];
  wan: Site['wan'];
  zones: ZoneInput[];
  access?: AccessRule[];
  /** Number of devices per profile id. */
  devices: Record<string, number>;
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * Updates all suggested values after a change.
 *
 * A value counts as suggested if it equals the suggestion for the previous
 * plan. Those values follow the change, everything the user has set by hand
 * stays as it is. This needs no extra bookkeeping in the project file.
 */
export function replan(previous: Site, next: Site): Site {
  const site = structuredClone(next);
  const oldZone = (id: string) => previous.zones.find((zone) => zone.id === id);

  const oldSubnets = suggestSubnets(previous);
  const newSubnets = suggestSubnets(site);
  for (const zone of site.zones) {
    const old = oldZone(zone.id);
    if (!old || (old.subnet === zone.subnet && old.subnet === oldSubnets[zone.id])) {
      zone.subnet = newSubnets[zone.id]!;
    }
    const newHosts = suggestHostAddresses(zone.subnet);
    if (!old) {
      zone.gateway = newHosts.gateway;
      if (zone.dhcp.enabled) Object.assign(zone.dhcp, { start: newHosts.start, end: newHosts.end });
      continue;
    }
    const oldHosts = suggestHostAddresses(old.subnet);
    if (zone.gateway === old.gateway && old.gateway === oldHosts.gateway) zone.gateway = newHosts.gateway;
    if (zone.dhcp.enabled && old.dhcp.enabled) {
      for (const key of ['start', 'end'] as const) {
        if (zone.dhcp[key] === old.dhcp[key] && old.dhcp[key] === oldHosts[key]) zone.dhcp[key] = newHosts[key];
      }
    }
  }

  const oldManagementIps = suggestManagementIps(previous);
  const newManagementIps = suggestManagementIps(site);
  for (const device of site.devices) {
    const old = previous.devices.find((candidate) => candidate.id === device.id);
    const untouched = device.managementIp === old?.managementIp && old?.managementIp === oldManagementIps[device.id];
    if (!old || untouched || newManagementIps[device.id] === undefined) {
      device.managementIp = newManagementIps[device.id];
      if (device.managementIp === undefined) delete device.managementIp;
    }
  }

  const transit = suggestTransit(site);
  if (!transit) delete site.transit;
  else if (!site.transit || (same(site.transit, previous.transit) && same(previous.transit, suggestTransit(previous)))) {
    site.transit = transit;
  }

  if (same(site.links, previous.links) && same(previous.links, suggestLinks(previous))) {
    site.links = suggestLinks(site);
  }
  if (
    same(site.portAssignments, previous.portAssignments) &&
    same(previous.portAssignments, suggestPortAssignments(previous))
  ) {
    site.portAssignments = suggestPortAssignments(site);
  }

  return dropDanglingReferences(site);
}

/** Removes rules, links and assignments of zones and devices that no longer exist. */
function dropDanglingReferences(site: Site): Site {
  const zones = new Set(site.zones.map((zone) => zone.id));
  const devices = new Set(site.devices.map((device) => device.id));
  return {
    ...site,
    access: site.access.filter((rule) => zones.has(rule.from) && zones.has(rule.to)),
    links: site.links.filter((link) => devices.has(link.a.device) && devices.has(link.b.device)),
    portAssignments: site.portAssignments.filter(
      (assignment) => zones.has(assignment.zone) && devices.has(assignment.device),
    ),
  };
}

export function newZone(site: Site, input: ZoneInput): Zone {
  const slug = input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  let id = slug;
  for (let n = 2; site.zones.some((zone) => zone.id === id); n++) id = `${slug}-${n}`;
  const automaticDhcp = input.role === 'user' || input.role === 'guest';
  // replan() fills in the addresses, because they depend on all other zones.
  const placeholder = '0.0.0.0';
  return {
    id,
    name: input.name,
    role: input.role,
    vlan: input.vlan ?? suggestVlan(site, input.role),
    hosts: input.hosts,
    reservePercent: input.reservePercent ?? 30,
    wiredPorts: input.wiredPorts,
    subnet: `${placeholder}/30`,
    gateway: placeholder,
    dhcp: automaticDhcp
      ? { enabled: true, start: placeholder, end: placeholder, dns: DEFAULT_DNS }
      : { enabled: false },
    internet: input.internet ?? input.role !== 'management',
  };
}

export const addZone = (site: Site, input: ZoneInput): Site =>
  replan(site, { ...site, zones: [...site.zones, newZone(site, input)] });

/** DHCP settings for a zone in which DHCP gets switched on. */
export function defaultDhcp(zone: Zone): Zone['dhcp'] {
  const { start, end } = suggestHostAddresses(zone.subnet);
  return { enabled: true, start, end, dns: DEFAULT_DNS };
}

const ROLE_ORDER: Device['role'][] = ['gateway', 'core', 'access'];

/** Changes how many devices of one model are used. Existing devices keep their names. */
export function setDeviceCount(site: Site, profileId: string, count: number): Site {
  const profile = findProfile(profileId);
  if (!profile) throw new Error(`Unknown device profile: ${profileId}`);
  const kept = site.devices.filter((device) => device.profile === profileId).slice(0, count);
  const devices = site.devices.filter((device) => device.profile !== profileId || kept.includes(device));

  const [kind, namePrefix] = profile.kind === 'router' ? ['rt', 'RT'] : ['sw', 'SW'];
  // Device ids are unique in the whole project. The first site has no prefix, so that old files stay valid.
  const idPrefix = site.id === 'hq' ? kind : `${site.id}-${kind}`;
  const isTaken = (id: string, hostname: string) =>
    devices.some((device) => device.id === id || device.hostname.toUpperCase() === hostname);
  for (let missing = count - kept.length; missing > 0; missing--) {
    let number = 1;
    const id = () => `${idPrefix}${number}`;
    const hostname = () => `${namePrefix}-${site.id.toUpperCase()}-${String(number).padStart(2, '0')}`;
    while (isTaken(id(), hostname())) number++;
    devices.push({ id: id(), profile: profileId, hostname: hostname(), role: 'access' });
  }
  return replan(site, { ...site, devices: assignRoles(devices) });
}

export function removeDevice(site: Site, id: string): Site {
  return replan(site, { ...site, devices: assignRoles(site.devices.filter((device) => device.id !== id)) });
}

/** The first layer 3 switch routes between the VLANs, all other switches work on layer 2. */
function assignRoles(devices: Device[]): Device[] {
  const isLayer3Switch = (device: Device) => {
    const profile = findProfile(device.profile);
    return profile?.kind === 'switch' && profile.features.layer3;
  };
  const core = devices.find((device) => device.role === 'core') ?? devices.find(isLayer3Switch);
  return devices
    .map((device): Device => {
      if (findProfile(device.profile)?.kind === 'router') return { ...device, role: 'gateway' };
      return { ...device, role: device.id === core?.id ? 'core' : 'access' };
    })
    .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
}

/** Builds a complete plan from the few values a user has to know. */
export function proposeProject(input: PlanInput): ProjectFile {
  let site: Site = {
    id: 'hq',
    name: 'HQ',
    addressing: { supernet: input.supernet, mode: input.mode ?? 'readable' },
    vlans: { native: 999, parking: 998 },
    ssh: true,
    wan: input.wan,
    zones: [],
    access: [],
    devices: [],
    links: [],
    portAssignments: [],
  };
  for (const zone of input.zones) site = addZone(site, zone);
  // Layer 3 switches first, so that the central switch gets number 01.
  const profiles = [...PROFILES].sort((a, b) => Number(b.features.layer3) - Number(a.features.layer3));
  for (const { id } of profiles) {
    if (input.devices[id]) site = setDeviceCount(site, id, input.devices[id]);
  }
  return {
    schemaVersion: 1,
    project: { name: input.name, domain: input.domain },
    sites: [{ ...site, access: input.access ?? [] }],
    siteLinks: [],
  };
}

/** Discards manual changes and returns to the suggested values. */
export function resetToSuggestions(site: Site, part: 'addresses' | 'links' | 'ports'): Site {
  const next = structuredClone(site);
  if (part === 'links') {
    next.links = suggestLinks(next);
    return next;
  }
  if (part === 'ports') {
    next.portAssignments = suggestPortAssignments(next);
    return next;
  }
  const subnets = suggestSubnets(next);
  for (const zone of next.zones) {
    zone.subnet = subnets[zone.id]!;
    const { gateway, start, end } = suggestHostAddresses(zone.subnet);
    zone.gateway = gateway;
    if (zone.dhcp.enabled) Object.assign(zone.dhcp, { start, end });
  }
  const managementIps = suggestManagementIps(next);
  for (const device of next.devices) {
    if (managementIps[device.id]) device.managementIp = managementIps[device.id];
  }
  const transit = suggestTransit(next);
  if (transit) next.transit = transit;
  return next;
}

/** Switches bundled cables on or off. The cables are suggested again, because both variants need other ports. */
export function setDoubleLinks(site: Site, doubleLinks: boolean): Site {
  const next = { ...site, doubleLinks };
  return replan(site, { ...next, links: suggestLinks(next) });
}

/** Puts one port into a zone, or takes it out of use with zoneId null. */
export function assignPort(site: Site, deviceId: string, portName: string, zoneId: string | null): Site {
  const portAssignments = site.portAssignments.filter((assignment) => assignment.device !== deviceId);
  const zoneOf = new Map(
    site.portAssignments
      .filter((assignment) => assignment.device === deviceId)
      .flatMap((assignment) => assignedPorts(assignment).map((port) => [port, assignment.zone] as const)),
  );
  if (zoneId === null) zoneOf.delete(portName);
  else zoneOf.set(portName, zoneId);

  for (const { name, prefix, number } of portsOf(profileOf(deviceOf(site, deviceId)))) {
    const zone = zoneOf.get(name);
    if (!zone) continue;
    const last = portAssignments.at(-1);
    if (last?.device === deviceId && last.zone === zone && last.prefix === prefix && last.to === number - 1) {
      portAssignments[portAssignments.length - 1] = { ...last, to: number };
    } else {
      portAssignments.push({ device: deviceId, prefix, from: number, to: number, zone });
    }
  }
  return { ...site, portAssignments };
}
