import { firstHost, formatIp, lastHost, parseSubnet } from '../ip';
import { portsOf, profileOf } from '../profiles';
import type { ProjectFile, Site, SiteLine, SiteLink, SiteZoneRef, Zone } from './schema';
import { gatewayRouter, linksOf, wanPort } from './topology';

/** All connections of a site to other sites. */
export const siteLinksOf = (project: ProjectFile, siteId: string): { link: SiteLink; peer: Site }[] =>
  project.siteLinks.flatMap((link) => {
    const peerId = link.a.site === siteId ? link.b.site : link.b.site === siteId ? link.a.site : undefined;
    const peer = project.sites.find((site) => site.id === peerId);
    return peer ? [{ link, peer }] : [];
  });

export interface Line {
  link: SiteLine;
  peer: Site;
  /** Router port, undefined if the router has no free port. */
  port: string | undefined;
  address: string;
  prefix: number;
}

/** The direct lines of a site. Ports that are not set in the plan are chosen here, built-in ports first. */
export function linesOf(project: ProjectFile, site: Site): Line[] {
  const router = gatewayRouter(site);
  const links = siteLinksOf(project, site.id).flatMap(({ link, peer }) => (link.type === 'line' ? [{ link, peer }] : []));
  const ownPort = ({ a, b }: SiteLine) => (a.site === site.id ? a : b).port;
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

export interface VpnPeer {
  peer: Site;
  /** Internet address of its router, undefined if it has no fixed one. */
  address: string | undefined;
}

/** The sites at the other ends of the VPN tunnels. */
export const vpnPeersOf = (project: ProjectFile, site: Site): VpnPeer[] =>
  siteLinksOf(project, site.id)
    .filter(({ link }) => link.type === 'vpn')
    .map(({ peer }) => ({ peer, address: peer.wan.type === 'static' ? peer.wan.address.split('/')[0] : undefined }));

/** Sites that can be reached: over lines also through another site, over VPN only directly. */
export function reachableSites(project: ProjectFile, siteId: string): Site[] {
  const reached = new Set([siteId]);
  for (const id of reached) {
    for (const { link, peer } of siteLinksOf(project, id)) if (link.type === 'line') reached.add(peer.id);
  }
  for (const { peer } of siteLinksOf(project, siteId)) reached.add(peer.id);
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
