// IPv4 arithmetic. Addresses are handled as unsigned 32-bit numbers.

export interface Subnet {
  network: number;
  prefix: number;
}

export function isIp(text: string): boolean {
  const parts = text.split('.');
  return parts.length === 4 && parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255);
}

export function parseIp(text: string): number {
  if (!isIp(text)) throw new Error(`Invalid IPv4 address: ${text}`);
  return text.split('.').reduce((value, part) => value * 256 + Number(part), 0);
}

export function formatIp(value: number): string {
  return [24, 16, 8, 0].map((shift) => (value >>> shift) & 255).join('.');
}

export const sizeOf = (prefix: number): number => 2 ** (32 - prefix);

/** Splits "address/prefix" without requiring the address to be the network address. */
export function parseInterfaceAddress(text: string): { address: number; subnet: Subnet } {
  const match = /^([\d.]+)\/(\d|[12]\d|3[0-2])$/.exec(text);
  if (!match || !isIp(match[1]!)) throw new Error(`Invalid address with prefix: ${text}`);
  const address = parseIp(match[1]!);
  const prefix = Number(match[2]);
  return { address, subnet: { network: address - (address % sizeOf(prefix)), prefix } };
}

export function parseSubnet(text: string): Subnet {
  const { address, subnet } = parseInterfaceAddress(text);
  if (address !== subnet.network) throw new Error(`Not a network address: ${text}`);
  return subnet;
}

export const formatSubnet = (subnet: Subnet): string => `${formatIp(subnet.network)}/${subnet.prefix}`;

export const lastAddress = (subnet: Subnet): number => subnet.network + sizeOf(subnet.prefix) - 1;

export const wildcard = (prefix: number): string => formatIp(sizeOf(prefix) - 1);

export const netmask = (prefix: number): string => formatIp(2 ** 32 - sizeOf(prefix));

/** Prefix length of a dotted netmask, or undefined if the mask is not contiguous. */
export function prefixFromNetmask(mask: string): number | undefined {
  for (let prefix = 0; prefix <= 32; prefix++) {
    if (netmask(prefix) === mask) return prefix;
  }
  return undefined;
}

// The helpers below assume subnets of /30 or larger, which the schema guarantees.

export const firstHost = (subnet: Subnet): number => subnet.network + 1;

export const lastHost = (subnet: Subnet): number => lastAddress(subnet) - 1;

export const hostCount = (prefix: number): number => sizeOf(prefix) - 2;

export const isHostOf = (address: number, subnet: Subnet): boolean =>
  address >= firstHost(subnet) && address <= lastHost(subnet);

export const contains = (outer: Subnet, inner: Subnet): boolean =>
  inner.network >= outer.network && lastAddress(inner) <= lastAddress(outer);

export const overlaps = (a: Subnet, b: Subnet): boolean =>
  a.network <= lastAddress(b) && b.network <= lastAddress(a);

/** Smallest subnet (longest prefix, at most /30) with room for the given number of hosts. */
export function prefixForHosts(hosts: number): number {
  let prefix = 30;
  while (prefix > 0 && hostCount(prefix) < hosts) prefix--;
  return prefix;
}

/** Lowest (or highest) free, correctly aligned subnet of the given size. */
export function findFreeSubnet(
  supernet: Subnet,
  prefix: number,
  taken: readonly Subnet[],
  from: 'start' | 'end' = 'start',
): Subnet | undefined {
  if (prefix < supernet.prefix) return undefined;
  const size = sizeOf(prefix);
  let candidate: Subnet = {
    network: from === 'start' ? supernet.network : lastAddress(supernet) - size + 1,
    prefix,
  };
  while (contains(supernet, candidate)) {
    const blocker = taken.find((subnet) => overlaps(subnet, candidate));
    if (!blocker) return candidate;
    // Jump over the blocking subnet instead of testing every position.
    const network =
      from === 'start'
        ? Math.ceil((lastAddress(blocker) + 1) / size) * size
        : (Math.floor(blocker.network / size) - 1) * size;
    if (network < 0) return undefined;
    candidate = { network, prefix };
  }
  return undefined;
}

export const PRIVATE_RANGES = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'].map(parseSubnet);

export const isPrivate = (subnet: Subnet): boolean => PRIVATE_RANGES.some((range) => contains(range, subnet));
