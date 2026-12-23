import { firstHost, formatIp, lastHost, parseSubnet } from '../ip';
import { portsOf, profileOf } from '../profiles';
import type { ProjectFile, Site, SiteLink, SiteZoneRef, Zone } from './schema';
import { gatewayRouter, linksOf, wanPort } from './topology';

/** All connections of a site to other sites. */
export const siteLinksOf = (project: ProjectFile, siteId: string): { link: SiteLink; peer: Site }[] =>
  project.siteLinks.flatMap((link) => {
    const peerId = link.a.site === siteId ? link.b.site : link.b.site === siteId ? link.a.site : undefined;
    const peer = project.sites.find((site) => site.id === peerId);
    return peer ? [{ link, peer }] : [];
  });

export interface Line {
  link: SiteLink;
  peer: Site;
  /** Router port, undefined if the router has no free port. */
  port: string | undefined;
  address: string;
  prefix: number;
}

/** The direct lines of a site. Ports that are not set in the plan are chosen here, built-in ports first. */
export function linesOf(project: ProjectFile, site: Site): Line[] {
  const router = gatewayRouter(site);
  const links = siteLinksOf(project, site.id);
  const ownPort = ({ a, b }: SiteLink) => (a.site === site.id ? a : b).port;
  const taken = new Set([
    ...(router ? linksOf(site, router.id).map(({ own }) => own.port) : []),
    ...links.map(({ link }) => ownPort(link)),
    wanPort(site),
  ]);
  const ports = router ? portsOf(profileOf(router)) : [];
  const free = [...ports.filter((port) => !port.requiresModule), ...ports.filter((port) => port.requiresModule)]
    .map((port) => port.name)
    .filter((name) => !taken.has(name));
  return links.map(({ link, peer }) => {
    const subnet = parseSubnet(link.subnet);
    // The first site of the link gets the first address, the second site the last one.
    const address = link.a.site === site.id ? firstHost(subnet) : lastHost(subnet);
    return { link, peer, port: ownPort(link) ?? free.shift(), address: formatIp(address), prefix: subnet.prefix };
  });
}

/** Sites that can be reached over the lines, directly or through another site. */
export function reachableSites(project: ProjectFile, siteId: string): Site[] {
  const reached = new Set([siteId]);
  for (const id of reached) {
    for (const { peer } of siteLinksOf(project, id)) reached.add(peer.id);
  }
  return project.sites.filter((site) => site.id !== siteId && reached.has(site.id));
}

export const isSameZone = (a: SiteZoneRef, b: SiteZoneRef): boolean => a.site === b.site && a.zone === b.zone;

export interface RemoteRule {
  /** Zone at the other site. */
  zone: Zone;
  /** False if the zone may only answer. */
  mayStart: boolean;
}

/** What a zone may reach at other sites. Rules for sites without a connection have no effect. */
export function remoteRules(project: ProjectFile, site: Site, zone: Zone): RemoteRule[] {
  const own = { site: site.id, zone: zone.id };
  const reachable = reachableSites(project, site.id);
  return (project.siteAccess ?? []).flatMap((rule) => {
    const isFrom = isSameZone(rule.from, own);
    if (!isFrom && !isSameZone(rule.to, own)) return [];
    const other = isFrom ? rule.to : rule.from;
    const target = reachable
      .find((candidate) => candidate.id === other.site)
      ?.zones.find((candidate) => candidate.id === other.zone);
    return target ? [{ zone: target, mayStart: rule.mode === 'both' || isFrom }] : [];
  });
}
