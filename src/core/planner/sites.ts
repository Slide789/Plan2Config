import { contains, findFreeSubnet, formatSubnet, overlaps, parseSubnet, PRIVATE_RANGES, sizeOf, type Subnet } from '../ip';
import {
  gatewayRouter,
  isSameZone,
  siteOf,
  type ProjectFile,
  type Site,
  type SiteAccessRule,
  type SiteZoneRef,
} from '../model';
import { addZone, setDeviceCount } from './index';

/** Lines between sites get their own small networks from this range. */
const LINE_RANGE = parseSubnet('172.31.255.0/24');

/** A range of the same size as the first site: 10.10.0.0/16 is followed by 10.20.0.0/16. */
export function suggestSupernet(project: ProjectFile): string {
  const taken = project.sites.map((site) => parseSubnet(site.addressing.supernet));
  const first = taken[0]!;
  const isFree = (subnet: Subnet) => !taken.some((other) => overlaps(other, subnet));
  const own = PRIVATE_RANGES.find((range) => contains(range, first))!;
  for (let step = 1; step < 25; step++) {
    // Ten steps of the last changeable octet are easy to read, but only fit for whole octets.
    const candidate = { network: first.network + step * 10 * sizeOf(first.prefix), prefix: first.prefix };
    if (first.prefix % 8 === 0 && contains(own, candidate) && isFree(candidate)) return formatSubnet(candidate);
  }
  for (const range of [own, ...PRIVATE_RANGES]) {
    const free = findFreeSubnet(range, first.prefix, taken);
    if (free) return formatSubnet(free);
  }
  return formatSubnet(first); // P10 reports the overlap
}

function suggestLineSubnet(project: ProjectFile): string {
  const taken = [
    ...project.sites.map((site) => site.addressing.supernet),
    ...project.siteLinks.map((link) => link.subnet),
  ].map(parseSubnet);
  for (const range of [LINE_RANGE, ...PRIVATE_RANGES]) {
    const free = findFreeSubnet(range, 30, taken, 'end');
    if (free) return formatSubnet(free);
  }
  return formatSubnet({ ...LINE_RANGE, prefix: 30 });
}

/** 203.0.113.0/24 is reserved for documentation, so nobody owns these addresses. Every site gets a /30. */
export function exampleWan(index: number): { address: string; gateway: string } {
  return { address: `203.0.113.${index * 4 + 2}/30`, gateway: `203.0.113.${index * 4 + 1}` };
}

/** Adds a small office with the same models as the first site and connects it to the first site. */
export function addSite(project: ProjectFile, name: (number: number) => string): ProjectFile {
  const main = siteOf(project);
  let number = 1;
  while (project.sites.some((site) => site.id === `br${number}`)) number++;
  const id = `br${number}`;
  let site: Site = {
    id,
    name: name(number),
    addressing: { supernet: suggestSupernet(project), mode: main.addressing.mode },
    vlans: main.vlans,
    ssh: main.ssh,
    ...(main.portSecurity ? { portSecurity: true } : {}),
    ...(main.dhcpSnooping ? { dhcpSnooping: true } : {}),
    ...(main.spanningTree ? { spanningTree: true } : {}),
    wan: main.wan.type === 'static' ? { type: 'static', ...exampleWan(number) } : { type: 'dhcp' },
    zones: [],
    access: [],
    devices: [],
    links: [],
    portAssignments: [],
  };
  site = addZone(site, { name: 'OFFICE', role: 'user', hosts: 10, wiredPorts: 8 });
  site = addZone(site, { name: 'MGMT', role: 'management', hosts: 3, wiredPorts: 2 });
  site = setDeviceCount(site, gatewayRouter(main)?.profile ?? 'isr-2911', 1);
  site = setDeviceCount(site, 'c2960-24tt', 1);
  site = { ...site, access: [{ from: 'mgmt', to: 'office', mode: 'oneWay' }] };

  const connected: ProjectFile = {
    ...project,
    sites: [...project.sites, site],
    siteLinks: [
      ...project.siteLinks,
      { type: 'line', subnet: suggestLineSubnet({ ...project, sites: [...project.sites, site] }), a: { site: main.id }, b: { site: id } },
    ],
  };
  const office = main.zones.find((zone) => zone.role === 'user');
  if (!office) return connected;
  return {
    ...connected,
    siteAccess: [
      ...(project.siteAccess ?? []),
      { from: { site: main.id, zone: office.id }, to: { site: id, zone: 'office' }, mode: 'both' },
    ],
  };
}

export const removeSite = (project: ProjectFile, id: string): ProjectFile =>
  cleanUp({
    ...project,
    sites: project.sites.filter((site) => site.id !== id),
    siteLinks: project.siteLinks.filter(({ a, b }) => a.site !== id && b.site !== id),
  });

/** Replaces the site with the same id. */
export const updateSite = (project: ProjectFile, site: Site): ProjectFile =>
  cleanUp({ ...project, sites: project.sites.map((other) => (other.id === site.id ? site : other)) });

/** Removes rules for zones that no longer exist. */
function cleanUp(project: ProjectFile): ProjectFile {
  if (!project.siteAccess) return project;
  const exists = (ref: SiteZoneRef) =>
    project.sites.some((site) => site.id === ref.site && site.zones.some((zone) => zone.id === ref.zone));
  return { ...project, siteAccess: project.siteAccess.filter(({ from, to }) => exists(from) && exists(to)) };
}

/** Connects or separates two sites. */
export function setConnected(project: ProjectFile, a: string, b: string, connected: boolean): ProjectFile {
  const others = project.siteLinks.filter((link) => ![link.a.site, link.b.site].every((id) => id === a || id === b));
  if (!connected) return { ...project, siteLinks: others };
  const link = { type: 'line' as const, subnet: suggestLineSubnet({ ...project, siteLinks: others }), a: { site: a }, b: { site: b } };
  return { ...project, siteLinks: [...others, link] };
}

/** True if devices of one zone may open connections to a zone of another site. */
export const mayReachSite = (project: ProjectFile, from: SiteZoneRef, to: SiteZoneRef): boolean =>
  (project.siteAccess ?? []).some(
    (rule) =>
      (isSameZone(rule.from, from) && isSameZone(rule.to, to)) ||
      (rule.mode === 'both' && isSameZone(rule.from, to) && isSameZone(rule.to, from)),
  );

export function setSiteAccess(project: ProjectFile, from: SiteZoneRef, to: SiteZoneRef, allowed: boolean): ProjectFile {
  const reverse = mayReachSite(project, to, from);
  const others = (project.siteAccess ?? []).filter(
    (rule) => ![rule.from, rule.to].every((end) => isSameZone(end, from) || isSameZone(end, to)),
  );
  const rules: SiteAccessRule[] =
    allowed || reverse
      ? [{ from: allowed ? from : to, to: allowed ? to : from, mode: allowed && reverse ? 'both' : 'oneWay' }]
      : [];
  return { ...project, siteAccess: [...others, ...rules] };
}
