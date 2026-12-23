import { deviceOf, type Link, type Site } from '../model';
import { finding, type Finding } from './findings';

const pairOf = ({ a, b }: Link): string => [a.device, b.device].sort().join(' ');
const isGigabit = (port: string): boolean => port.startsWith('Gigabit');

/** P09: bundles that cannot work, and cables that form a loop. */
export function checkCables(site: Site): Finding[] {
  const findings: Finding[] = [];
  const names = ({ a, b }: Link) => ({ a: deviceOf(site, a.device).hostname, b: deviceOf(site, b.device).hostname });

  const bundles = new Set(site.links.flatMap((link) => link.bundle ?? []));
  for (const bundle of bundles) {
    const links = site.links.filter((link) => link.bundle === bundle);
    const [first] = links as [Link];
    if (links.length < 2 || links.some((link) => link.type !== 'trunk' || pairOf(link) !== pairOf(first) || touchesRouter(site, link))) {
      findings.push(finding('P09', 'bundleBroken', 'error', names(first)));
    } else if (new Set(links.flatMap(({ a, b }) => [isGigabit(a.port), isGigabit(b.port)])).size > 1) {
      findings.push(finding('P09', 'mixedSpeed', 'error', names(first)));
    }
  }

  // A cable between two devices that are already connected closes a loop. A bundle counts as one cable.
  const groups = new Map(site.devices.map((device) => [device.id, device.id]));
  const seen = new Set<number>();
  const pairs = new Set<string>();
  for (const link of site.links) {
    if (touchesRouter(site, link)) continue; // more than one cable to the router is reported by P06
    if (link.bundle !== undefined) {
      if (seen.has(link.bundle)) continue;
      seen.add(link.bundle);
    }
    const [a, b] = [groups.get(link.a.device)!, groups.get(link.b.device)!];
    if (a !== b) for (const [id, group] of groups) if (group === b) groups.set(id, a);
    if (a === b && pairs.has(pairOf(link))) findings.push(finding('P09', 'parallel', 'hint', names(link)));
    else if (a === b && !site.spanningTree) findings.push(finding('P09', 'ring', 'warning', names(link)));
    pairs.add(pairOf(link));
  }
  return findings;
}

const touchesRouter = (site: Site, { a, b }: Link): boolean =>
  [a, b].some(({ device }) => deviceOf(site, device).role === 'gateway');
