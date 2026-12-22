const INTERFACE_TYPES = [
  'FastEthernet',
  'GigabitEthernet',
  'TenGigabitEthernet',
  'Ethernet',
  'Vlan',
  'Loopback',
  'Port-channel',
  'Serial',
  'Tunnel',
];

/** Turns "gi0/1", "Gig 0/1" and "GigabitEthernet0/1" into the same name. */
export function canonicalInterface(text: string): string {
  const match = /^([a-z-]+)\s*(\d[\d/.]*)$/i.exec(text.trim());
  if (!match) return text.trim();
  const [, type, number] = match as unknown as [string, string, string];
  const full = INTERFACE_TYPES.find((candidate) => candidate.toLowerCase().startsWith(type.toLowerCase()));
  return `${full ?? type}${number}`;
}

/** Expands "range FastEthernet0/1 - 3 , GigabitEthernet0/1" to single interfaces. */
export function expandInterfaces(text: string): string[] {
  const list = /^range\s+(.*)$/i.exec(text.trim())?.[1];
  if (list === undefined) return [canonicalInterface(text)];
  return list.split(',').flatMap((part) => {
    const match = /^(.*?)(\d+)\s*(?:-\s*(\d+))?$/.exec(part.trim());
    if (!match) return [];
    const from = Number(match[2]);
    const to = Number(match[3] ?? from);
    if (to - from > 999) return [];
    return Array.from({ length: Math.max(0, to - from + 1) }, (_, index) =>
      canonicalInterface(`${match[1]}${from + index}`),
    );
  });
}

/** Expands "10,20-22" to [10, 20, 21, 22]. */
export function parseVlanList(text: string): number[] {
  return text.split(',').flatMap((part) => {
    const match = /^\s*(\d{1,4})(?:\s*-\s*(\d{1,4}))?\s*$/.exec(part);
    if (!match) return [];
    const from = Number(match[1]);
    const to = Number(match[2] ?? from);
    return Array.from({ length: Math.max(0, to - from + 1) }, (_, index) => from + index);
  });
}
