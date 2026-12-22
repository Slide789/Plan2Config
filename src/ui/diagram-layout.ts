import { linksOf, type Site } from '../core/model';

export interface Point {
  x: number;
  y: number;
}

const COLUMN = 280;
const ROW = 170;

/** Arranges the devices in rows below the router. Positions chosen by the user are kept. */
export function layoutDevices(site: Site): Record<string, Point> {
  const rows: string[][] = [];
  const placed = new Set<string>();
  let row = site.devices.filter((device) => device.role === 'gateway').map((device) => device.id);
  while (row.length > 0) {
    rows.push(row);
    row.forEach((id) => placed.add(id));
    const next = row.flatMap((id) => linksOf(site, id).map(({ peer }) => peer.device));
    row = [...new Set(next)].filter((id) => !placed.has(id));
  }
  const unconnected = site.devices.map((device) => device.id).filter((id) => !placed.has(id));
  if (unconnected.length > 0) rows.push(unconnected);

  const automatic = rows.flatMap((ids, y) =>
    ids.map((id, index) => [id, { x: (index - (ids.length - 1) / 2) * COLUMN, y: y * ROW }] as const),
  );
  const manual = site.devices.flatMap((device) => (device.position ? [[device.id, device.position] as const] : []));
  return Object.fromEntries([...automatic, ...manual]);
}

export const shortPort = (name: string): string =>
  name.replace('GigabitEthernet', 'Gi').replace('FastEthernet', 'Fa');
