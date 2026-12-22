import type { Site } from '../core/model';

/** Every zone keeps its cable colour through all views. */
export const zoneColor = (site: Site, zoneId: string): string =>
  `cable-${site.zones.findIndex((zone) => zone.id === zoneId) % 8}`;

export function ZoneTag({ site, zoneId }: { site: Site; zoneId: string }) {
  const zone = site.zones.find((candidate) => candidate.id === zoneId);
  return <span className={`zone-tag ${zoneColor(site, zoneId)}`}>{zone?.name}</span>;
}
