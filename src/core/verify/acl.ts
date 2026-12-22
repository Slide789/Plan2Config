import { parseIp } from '../ip';
import type { AclAddress, AclEntry, PortMatch } from '../parse';

export interface Packet {
  protocol: 'tcp' | 'udp' | 'icmp';
  source: number;
  destination: number;
  sourcePort?: number;
  destinationPort?: number;
  /** Part of an existing TCP connection (ACK or RST is set). */
  established?: boolean;
  icmpType?: 'echo' | 'echo-reply';
}

export type Verdict = 'permit' | 'deny' | 'unknown';

function matchesAddress(address: number, { ip, wildcard }: AclAddress): boolean {
  // A 1 bit in the wildcard mask means "do not compare this bit".
  const compare = ~parseIp(wildcard);
  return (address & compare) === (parseIp(ip) & compare);
}

function matchesPort(port: number | undefined, match: PortMatch | undefined): boolean {
  if (!match) return true;
  if (port === undefined) return false;
  const [first = 0, second = 0] = match.ports;
  switch (match.operator) {
    case 'eq':
      return match.ports.includes(port);
    case 'neq':
      return !match.ports.includes(port);
    case 'gt':
      return port > first;
    case 'lt':
      return port < first;
    case 'range':
      return port >= first && port <= second;
  }
}

function matches(entry: AclEntry, packet: Packet): boolean {
  return (
    (entry.protocol === 'ip' || entry.protocol === packet.protocol) &&
    matchesAddress(packet.source, entry.source) &&
    matchesAddress(packet.destination, entry.destination) &&
    matchesPort(packet.sourcePort, entry.sourcePort) &&
    matchesPort(packet.destinationPort, entry.destinationPort) &&
    (!entry.established || packet.established === true) &&
    (entry.icmpType === undefined || entry.icmpType === packet.icmpType)
  );
}

/** Works like a router: the first matching line decides, no match means deny. */
export function evaluate(entries: AclEntry[] | undefined, packet: Packet): Verdict {
  // IOS lets everything pass if the list does not exist or is empty.
  if (!entries || entries.length === 0) return 'permit';
  for (const entry of entries) {
    if (entry.unsupported) return 'unknown';
    if (matches(entry, packet)) return entry.action;
  }
  return 'deny';
}
