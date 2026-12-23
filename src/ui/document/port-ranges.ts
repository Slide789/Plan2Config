import { assignedPorts, linksOf, type Device, type Site } from '../../core/model';
import { portsOf, profileOf } from '../../core/profiles';
import { shortPort } from '../diagram-layout';

export interface PortRange {
  /** For example "Fa0/1–12". */
  name: string;
  count: number;
  zone?: string;
  /** Id of the device at the other end of the cable. */
  peer?: string;
}

/** Neighbouring ports with the same use become one line, so that a switch fits into a short table. */
export function portRanges(site: Site, device: Device): PortRange[] {
  const zoneOf = new Map(
    site.portAssignments
      .filter((assignment) => assignment.device === device.id)
      .flatMap((assignment) => assignedPorts(assignment).map((port) => [port, assignment.zone] as const)),
  );
  const peerOf = new Map(linksOf(site, device.id).map(({ own, peer }) => [own.port, peer.device]));

  const ranges: { prefix: string; from: number; to: number; zone?: string; peer?: string }[] = [];
  for (const { name, prefix, number } of portsOf(profileOf(device))) {
    const peer = peerOf.get(name);
    const zone = peer ? undefined : zoneOf.get(name);
    const last = ranges.at(-1);
    if (last && last.prefix === prefix && last.to === number - 1 && last.zone === zone && last.peer === peer) {
      last.to = number;
    } else {
      ranges.push({ prefix, from: number, to: number, ...(zone && { zone }), ...(peer && { peer }) });
    }
  }
  return ranges.map(({ prefix, from, to, ...use }) => ({
    name: shortPort(from === to ? `${prefix}${from}` : `${prefix}${from}–${to}`),
    count: to - from + 1,
    ...use,
  }));
}
