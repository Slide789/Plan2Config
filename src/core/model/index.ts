import { projectFileSchema, SCHEMA_VERSION, type ProjectFile, type Site, type Zone } from './schema';

export * from './schema';
export * from './sites';
export * from './topology';

export type LoadResult =
  | { ok: true; project: ProjectFile }
  | { ok: false; reason: 'notJson' | 'newerVersion' | 'invalid'; details: string[] };

export function loadProject(text: string): LoadResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'notJson', details: [] };
  }

  const version = (data as { schemaVersion?: unknown } | null)?.schemaVersion;
  if (typeof version === 'number' && version > SCHEMA_VERSION) {
    return { ok: false, reason: 'newerVersion', details: [] };
  }

  const result = projectFileSchema.safeParse(data);
  if (result.success) return { ok: true, project: result.data };
  return {
    ok: false,
    reason: 'invalid',
    details: result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
  };
}

export const saveProject = (project: ProjectFile): string => `${JSON.stringify(project, null, 2)}\n`;

/** The first site, which is the only one in most projects. */
export function siteOf(project: ProjectFile): Site {
  const [site] = project.sites;
  if (!site) throw new Error('A project needs a site');
  return site;
}

/** Hosts a zone has to fit: planned hosts plus reserve plus switches managed in this zone. */
export function requiredHosts(site: Site, zoneId: string): number {
  const zone = site.zones.find((candidate) => candidate.id === zoneId);
  if (!zone) return 0;
  const managedSwitches =
    managementZone(site)?.id === zoneId ? site.devices.filter((device) => device.role === 'access').length : 0;
  // Integer arithmetic first: 1.1 * 100 would be slightly more than 110.
  return Math.ceil((zone.hosts * (100 + zone.reservePercent)) / 100) + managedSwitches;
}

/** One PC and one phone behind it. */
const DEVICES_AT_A_DESK = 2;

/**
 * Port security: devices that may use one port of the zone. More devices than
 * ports means that there are access points, and all wireless devices of a zone
 * may be connected through the same port.
 */
export function suggestPortLimit(zone: Zone): number {
  const hosts = Math.ceil((zone.hosts * (100 + zone.reservePercent)) / 100);
  return hosts <= zone.wiredPorts ? DEVICES_AT_A_DESK : Math.min(Math.max(hosts, DEVICES_AT_A_DESK), 132);
}

export const portLimit = (zone: Zone): number => zone.portLimit ?? suggestPortLimit(zone);

/** SSH needs a management zone, because only that zone may reach the devices. */
export const hasRemoteAccess = (site: Site): boolean => site.ssh && managementZone(site) !== undefined;

/** The first management zone holds the management addresses of the switches. */
export const managementZone = (site: Site) => site.zones.find((zone) => zone.role === 'management');
