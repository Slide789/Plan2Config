import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { loadProject, siteOf, type Site } from '../../src/core/model';
import { connectDevices, setDeviceCount } from '../../src/core/planner';
import { portsOf, profileOf } from '../../src/core/profiles';
import { INTERNET, layoutFigure } from '../../src/ui/document/figure-layout';
import { portRanges } from '../../src/ui/document/port-ranges';

const PAPER = { width: 1010, height: 380 };

function example(name: string): Site {
  const result = loadProject(readFileSync(`examples/${name}.json`, 'utf8'));
  if (!result.ok) throw new Error(result.reason);
  return siteOf(result.project);
}

test('neighbouring ports with the same use are one range', () => {
  const site = example('medium');
  const ranges = portRanges(site, site.devices.find(({ hostname }) => hostname === 'SW-HQ-03')!);
  expect(ranges).toEqual([
    { name: 'Fa0/1–4', count: 4, zone: 'server' },
    { name: 'Fa0/5–6', count: 2, zone: 'mgmt' },
    { name: 'Fa0/7–24', count: 18 },
    { name: 'Gi0/1', count: 1, peer: 'sw2' },
    { name: 'Gi0/2', count: 1 },
  ]);
});

test.each(['small', 'medium', 'large'])('%s: the ranges contain every port once', (name) => {
  const site = example(name);
  for (const device of site.devices) {
    const total = portRanges(site, device).reduce((sum, { count }) => sum + count, 0);
    expect(total).toBe(portsOf(profileOf(device)).length);
  }
});

describe('diagram on paper', () => {
  const large = example('large');
  const moved = structuredClone(large);
  moved.devices.forEach((device, index) => (device.position = { x: index * 300, y: index * 170 }));
  const ring = structuredClone(large);
  ring.links.push(connectDevices(ring, 'sw2', 'sw3')!);
  const networks: [string, Site][] = [
    ['small', example('small')],
    ['medium', example('medium')],
    ['large', large],
    ['many switches', setDeviceCount(large, 'c2960-24tt', 9)],
    ['moved by hand', moved],
    ['switches connected in a ring', ring],
  ];

  test.each(networks)('%s: shows everything and no boxes overlap', (_name, site) => {
    const { boxes, cables, area } = layoutFigure(site, PAPER);
    expect(boxes.map(({ id }) => id).sort()).toEqual([INTERNET, ...site.devices.map(({ id }) => id)].sort());
    expect(cables).toHaveLength(site.links.length + 1);
    for (const box of boxes) {
      expect(box.x).toBeGreaterThanOrEqual(area.x);
      expect(box.y).toBeGreaterThanOrEqual(area.y);
      expect(box.x + box.width).toBeLessThanOrEqual(area.x + area.width);
      expect(box.y + box.height).toBeLessThanOrEqual(area.y + area.height);
      for (const other of boxes.filter((candidate) => candidate !== box)) {
        const isApart =
          box.x + box.width <= other.x ||
          other.x + other.width <= box.x ||
          box.y + box.height <= other.y ||
          other.y + other.height <= box.y;
        expect(isApart, `${box.id} and ${other.id}`).toBe(true);
      }
    }
  });

  test.each(networks)('%s: port names do not cover each other', (_name, site) => {
    const places = layoutFigure(site, PAPER).cables.flatMap(({ labels }) => labels.map(({ x, y }) => `${x} ${y}`));
    expect(new Set(places).size).toBe(places.length);
  });
});
