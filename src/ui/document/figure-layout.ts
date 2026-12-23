import { gatewayRouter, wanPort, type Link, type Site } from '../../core/model';
import { profileOf } from '../../core/profiles';
import { layoutDevices, shortPort } from '../diagram-layout';

/** Id of the box for the provider. Device ids start with a letter, so it cannot clash. */
export const INTERNET = '#internet';

const BOX_WIDTH = 180;
const PADDING = 12;
/** Text next to the icon: name, model and address. */
const HEAD_HEIGHT = 52;
const LINE_HEIGHT = 16;
const CHIP_HEIGHT = 20;
const CHIP_GAP = 5;
const LONGEST_NAME = 15;
/** Width of one character in the font of the port names. */
export const PORT_CHARACTER = 7.2;

export interface Chip {
  zoneId: string;
  text: string;
  x: number;
  y: number;
  width: number;
}

export interface Box {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  /** Model and address. */
  lines: string[];
  chips: Chip[];
}

export interface Cable {
  type: Link['type'] | 'wan';
  path: string;
  labels: { text: string; x: number; y: number; align: 'start' | 'middle' | 'end' }[];
}

export interface Figure {
  boxes: Box[];
  cables: Cable[];
  /** Area that contains everything, as for the viewBox of an SVG. */
  area: { x: number; y: number; width: number; height: number };
}

type Direction = 'down' | 'right';
type Side = 'top' | 'bottom' | 'left' | 'right';
interface End {
  device: string;
  port: string;
}

const shorten = (text: string) => (text.length > LONGEST_NAME ? `${text.slice(0, LONGEST_NAME - 1)}…` : text);

function measureBox(site: Site, id: string): Box {
  if (id === INTERNET) return { id, x: 0, y: 0, width: 104, height: 34, title: '', lines: [], chips: [] };
  const device = site.devices.find((candidate) => candidate.id === id)!;
  const address = device.role === 'gateway' && site.wan.type === 'static' ? site.wan.address : device.managementIp;
  const lines = [profileOf(device).displayName, ...(address ? [address] : [])];
  const headHeight = HEAD_HEIGHT + (lines.length - 1) * LINE_HEIGHT;

  const chips: Chip[] = [];
  let x = PADDING;
  let y = headHeight + CHIP_GAP;
  for (const zone of site.zones) {
    if (!site.portAssignments.some((entry) => entry.device === id && entry.zone === zone.id)) continue;
    const text = shorten(zone.name);
    const width = text.length * 7.6 + 16;
    if (x > PADDING && x + width > BOX_WIDTH - PADDING) {
      x = PADDING;
      y += CHIP_HEIGHT + CHIP_GAP;
    }
    chips.push({ zoneId: zone.id, text, x, y, width });
    x += width + CHIP_GAP;
  }
  const height = chips.length > 0 ? y + CHIP_HEIGHT + PADDING : headHeight + PADDING / 2;
  return { id, x: 0, y: 0, width: BOX_WIDTH, height, title: shorten(device.hostname), lines, chips };
}

/** Rows of devices, the provider first. Within a row, the order of the network diagram is kept. */
function rowsOf(site: Site): string[][] {
  const positions = Object.entries(layoutDevices(site)).sort(([, a], [, b]) => a.y - b.y || a.x - b.x);
  const rows = new Map<number, string[]>();
  for (const [id, { y }] of positions) rows.set(y, [...(rows.get(y) ?? []), id]);
  return [...(gatewayRouter(site) ? [[INTERNET]] : []), ...rows.values()];
}

function placeInRows(site: Site, boxes: Map<string, Box>, direction: Direction): void {
  // Side by side, the names of both ports have to fit between two boxes.
  const longest = Math.max(4, ...site.links.flatMap(({ a, b }) => [a, b]).map(({ port }) => shortPort(port).length));
  const [gapAlong, gapAcross] = direction === 'down' ? [84, 36] : [longest * PORT_CHARACTER * 2 + 44, 26];
  const along = direction === 'down' ? 'height' : 'width';
  const across = direction === 'down' ? 'width' : 'height';
  let depth = 0;
  for (const row of rowsOf(site)) {
    const members = row.map((id) => boxes.get(id)!);
    const total = members.reduce((sum, box) => sum + box[across] + gapAcross, -gapAcross);
    let position = -total / 2;
    for (const box of members) {
      [box.x, box.y] = direction === 'down' ? [position, depth] : [depth, position];
      position += box[across] + gapAcross;
    }
    depth += Math.max(...members.map((box) => box[along])) + (row[0] === INTERNET ? gapAlong * 0.75 : gapAlong);
  }
}

/** Keeps the arrangement the user has made by dragging, with more room for the port names. */
function placeByHand(site: Site, boxes: Map<string, Box>): void {
  for (const [id, { x, y }] of Object.entries(layoutDevices(site))) {
    const box = boxes.get(id)!;
    box.x = x - box.width / 2;
    box.y = y * 1.2;
  }
  const router = boxes.get(gatewayRouter(site)?.id ?? '');
  const internet = boxes.get(INTERNET);
  if (router && internet) {
    internet.x = router.x + (router.width - internet.width) / 2;
    internet.y = router.y - 100;
  }
}

function connect(site: Site, boxes: Map<string, Box>, direction: Direction): Cable[] {
  const router = gatewayRouter(site);
  const links: { type: Cable['type']; ends: [End, End] }[] = [
    ...(router
      ? [{ type: 'wan' as const, ends: [{ device: INTERNET, port: '' }, { device: router.id, port: wanPort(site) ?? '' }] as [End, End] }]
      : []),
    ...site.links.map(({ type, a, b }) => ({ type, ends: [a, b] as [End, End] })),
  ];

  const sideOf = (own: Box, peer: Box): Side => {
    if (direction === 'right') return own.x > peer.x ? 'left' : 'right';
    // Devices next to each other are connected by a curve below both.
    return own.y >= peer.y + peer.height ? 'top' : 'bottom';
  };

  // All cables on one side of a box are spread out, so that lines and port names do not cover each other.
  const slots = new Map<string, { key: string; order: number }[]>();
  links.forEach(({ ends }, index) =>
    ends.forEach((end, which) => {
      const own = boxes.get(end.device)!;
      const peer = boxes.get(ends[1 - which]!.device)!;
      const slot = `${own.id} ${sideOf(own, peer)}`;
      const order = direction === 'down' ? peer.x + peer.width / 2 : peer.y + peer.height / 2;
      slots.set(slot, [...(slots.get(slot) ?? []), { key: `${index} ${which}`, order }]);
    }),
  );
  for (const entries of slots.values()) entries.sort((a, b) => a.order - b.order);

  const anchor = (index: number, which: number, own: Box, side: Side) => {
    const entries = slots.get(`${own.id} ${side}`)!;
    const offset = entries.findIndex(({ key }) => key === `${index} ${which}`) - (entries.length - 1) / 2;
    const middle = { x: own.x + own.width / 2 + offset * 64, y: own.y + own.height / 2 + offset * 20 };
    if (side === 'top') return { x: middle.x, y: own.y };
    if (side === 'bottom') return { x: middle.x, y: own.y + own.height };
    return { x: side === 'left' ? own.x : own.x + own.width, y: middle.y };
  };

  return links.map(({ type, ends }, index) => {
    const [a, b] = ends.map((end, which) => {
      const own = boxes.get(end.device)!;
      const side = sideOf(own, boxes.get(ends[1 - which]!.device)!);
      return { port: end.port, side, ...anchor(index, which, own, side) };
    }) as [End & { side: Side; x: number; y: number }, End & { side: Side; x: number; y: number }];

    const reach = Math.max(48, direction === 'down' ? Math.abs(a.y - b.y) / 2 : Math.abs(a.x - b.x) / 2);
    const control = ({ side, x, y }: typeof a) =>
      ({
        top: `${x} ${y - reach}`,
        bottom: `${x} ${y + reach}`,
        left: `${x - reach} ${y}`,
        right: `${x + reach} ${y}`,
      })[side];
    return {
      type,
      path: `M${a.x} ${a.y}C${control(a)} ${control(b)} ${b.x} ${b.y}`,
      labels: [a, b]
        .filter(({ port }) => port !== '')
        .map(({ port, side, x, y }) => ({
          text: shortPort(port),
          x: side === 'left' ? x - 10 : side === 'right' ? x + 10 : x,
          y: side === 'top' ? y - 14 : side === 'bottom' ? y + 14 : y,
          align: side === 'left' ? 'end' : side === 'right' ? 'start' : 'middle',
        })),
    };
  });
}

function build(site: Site, direction: Direction, byHand: boolean): Figure {
  const ids = [...site.devices.map((device) => device.id), ...(gatewayRouter(site) ? [INTERNET] : [])];
  const boxes = new Map(ids.map((id) => [id, measureBox(site, id)]));

  // A box grows if many cables end on it.
  for (const device of site.devices) {
    const count = site.links.filter((link) => link.a.device === device.id || link.b.device === device.id).length;
    const box = boxes.get(device.id)!;
    if (direction === 'down') box.width = Math.max(box.width, count * 64);
    else box.height = Math.max(box.height, count * 20 + PADDING);
  }
  if (byHand) placeByHand(site, boxes);
  else placeInRows(site, boxes, direction);

  const all = [...boxes.values()];
  const margin = 8;
  const x = Math.min(...all.map((box) => box.x)) - margin;
  const y = Math.min(...all.map((box) => box.y)) - margin;
  // Curves between devices in the last row need some room below them or beside them.
  const last = 44;
  return {
    boxes: all,
    cables: connect(site, boxes, direction),
    area: {
      x,
      y,
      width: Math.max(...all.map((box) => box.x + box.width)) - x + (direction === 'right' ? last : margin),
      height: Math.max(...all.map((box) => box.y + box.height)) - y + (direction === 'down' ? last : margin),
    },
  };
}

/** Network diagram for paper. Of both directions, it takes the one that can be printed larger. */
export function layoutFigure(site: Site, paper: { width: number; height: number }): Figure {
  if (site.devices.some((device) => device.position)) return build(site, 'down', true);
  const scale = ({ area }: Figure) => Math.min(paper.width / area.width, paper.height / area.height);
  const down = build(site, 'down', false);
  const right = build(site, 'right', false);
  return scale(right) > scale(down) ? right : down;
}
