import { parseAclEntry } from './acl';
import { canonicalInterface, expandInterfaces, parseVlanList } from './names';
import type { ParsedConfig, ParsedCryptoMap, ParsedInterface, ParsedIsakmpPolicy, ParsedOspf, ParsedPool, ParsedVty } from './types';

export * from './types';
export { canonicalInterface };

const ALL_VLANS = Array.from({ length: 4094 }, (_, index) => index + 1);

/** Removes what a terminal adds to the output of a device. */
function cleanLines(text: string): string[] {
  return text
    .split(/\r?\n|\r/)
    // The prompt is erased with backspaces, the real line follows with its indentation.
    .map((line) => line.replace(/^.*--More--(?:.*[\b]| ?)/i, '').trimEnd())
    .filter((line) => line.trim() !== '');
}

type Section = (line: string, negated: boolean) => void;

/** Reads "show running-config" or a generated configuration. Unknown commands are skipped. */
export function parseConfig(text: string): ParsedConfig {
  const config: ParsedConfig = {
    ipRouting: false,
    interfaces: {},
    vlans: {},
    vlansKnown: false,
    dhcpSnooping: { enabled: false, vlans: [], option82: true },
    spanningTree: { priorities: {} },
    dhcpPools: [],
    dhcpExcluded: [],
    accessLists: {},
    natRules: [],
    routes: [],
    isakmpPolicies: [],
    transformSets: {},
    cryptoMaps: [],
    vtyLines: [],
  };

  let section: Section | undefined;
  for (const line of cleanLines(text)) {
    const command = line.trim();
    if (command.startsWith('!')) {
      // Running configurations separate their sections with "!".
      section = undefined;
      continue;
    }
    const negated = /^no\s/i.test(command);
    const positive = negated ? command.replace(/^no\s+/i, '') : command;
    // Commands inside a section are indented, all others start a new one.
    if (/^\s/.test(line) && section) {
      section(positive, negated);
      continue;
    }
    section = parseGlobal(config, positive, negated);
  }
  return config;
}

function parseGlobal(config: ParsedConfig, line: string, negated: boolean): Section | undefined {
  const match = (pattern: RegExp): string[] | undefined => pattern.exec(line)?.slice(1);
  let args: string[] | undefined;

  if (match(/^ip routing$/i)) {
    config.ipRouting = !negated;
    return undefined;
  }
  if (match(/^ip dhcp snooping$/i)) {
    config.dhcpSnooping.enabled = !negated;
    return undefined;
  }
  if (match(/^ip dhcp snooping information option$/i)) {
    config.dhcpSnooping.option82 = !negated;
    return undefined;
  }
  if (negated) return undefined;

  if ((args = match(/^interface\s+(.+)$/i))) {
    const targets = expandInterfaces(args[0]!).map(
      (name) => (config.interfaces[name] ??= { name, shutdown: false, accessGroups: [], switchport: true }),
    );
    return (command, isNegated) => targets.forEach((target) => parseInterfaceLine(target, command, isNegated));
  }
  if ((args = match(/^vlan\s+([\d,\s-]+)$/i))) {
    const ids = parseVlanList(args[0]!);
    config.vlansKnown = true;
    for (const id of ids) config.vlans[id] ??= '';
    return (command, isNegated) => {
      const name = /^name\s+(\S+)$/i.exec(command)?.[1];
      if (name && !isNegated) for (const id of ids) config.vlans[id] = name;
    };
  }
  if ((args = match(/^ip dhcp pool\s+(.+)$/i))) {
    const pool: ParsedPool = { name: args[0]!, dns: [] };
    config.dhcpPools.push(pool);
    return (command, isNegated) => {
      if (!isNegated) parsePoolLine(pool, command);
    };
  }
  if ((args = match(/^ip access-list\s+(standard|extended)\s+(\S+)$/i))) {
    const kind = args[0]!.toLowerCase() as 'standard' | 'extended';
    const entries = (config.accessLists[args[1]!] ??= []);
    return (command, isNegated) => {
      const entry = isNegated ? undefined : parseAclEntry(command, kind);
      if (entry) entries.push(entry);
    };
  }
  if (match(/^router ospf\s+\d+$/i)) {
    const ospf: ParsedOspf = { networks: [], redistributeStatic: false, passiveDefault: false, passive: {} };
    config.ospf = ospf;
    return (command, isNegated) => parseOspfLine(ospf, command, isNegated);
  }
  if (match(/^crypto isakmp policy\s+\d+$/i)) {
    const policy: ParsedIsakmpPolicy = { encryption: 'des', hash: 'sha', authentication: 'rsa-sig', group: '1' };
    config.isakmpPolicies.push(policy);
    return (command, isNegated) => {
      if (!isNegated) parsePolicyLine(policy, command.toLowerCase());
    };
  }
  if ((args = match(/^crypto map\s+(\S+)\s+\d+\s+ipsec-isakmp$/i))) {
    const map: ParsedCryptoMap = { name: args[0]!, peers: [] };
    config.cryptoMaps.push(map);
    return (command, isNegated) => {
      if (!isNegated) parseCryptoMapLine(map, command);
    };
  }
  if ((args = match(/^line vty\s+(\d+)(?:\s+(\d+))?$/i))) {
    const vty: ParsedVty = { from: Number(args[0]), to: Number(args[1] ?? args[0]) };
    config.vtyLines.push(vty);
    return (command, isNegated) => parseVtyLine(vty, command, isNegated);
  }

  if ((args = match(/^spanning-tree mode\s+(\S+)$/i))) config.spanningTree.mode = args[0]!.toLowerCase();
  else if ((args = match(/^spanning-tree vlan\s+([\d,\s-]+?)\s+priority\s+(\d+)$/i))) {
    for (const vlan of parseVlanList(args[0]!)) config.spanningTree.priorities[vlan] = Number(args[1]);
  } else if ((args = match(/^ip dhcp snooping vlan\s+([\d,\s-]+)$/i))) config.dhcpSnooping.vlans.push(...parseVlanList(args[0]!));
  else if ((args = match(/^crypto ipsec transform-set\s+(\S+)\s+(.+)$/i))) {
    config.transformSets[args[0]!] = args[1]!.toLowerCase().split(/\s+/);
  } else if ((args = match(/^hostname\s+(\S+)$/i))) config.hostname = args[0]!;
  else if ((args = match(/^ip default-gateway\s+([\d.]+)$/i))) config.defaultGateway = args[0]!;
  else if ((args = match(/^ip dhcp excluded-address\s+([\d.]+)(?:\s+([\d.]+))?$/i))) {
    config.dhcpExcluded.push({ from: args[0]!, to: args[1] ?? args[0]! });
  } else if ((args = match(/^ip nat inside source list\s+(\S+)\s+interface\s+(\S+)(\s+overload)?$/i))) {
    config.natRules.push({
      accessList: args[0]!,
      outside: canonicalInterface(args[1]!),
      overload: args[2] !== undefined,
    });
  } else if ((args = match(/^ip route\s+([\d.]+)\s+([\d.]+)\s+(\S+)/i))) {
    config.routes.push({ network: args[0]!, mask: args[1]!, target: args[2]! });
  } else if ((args = match(/^access-list\s+(\d+)\s+(.+)$/i))) {
    const number = Number(args[0]);
    const isStandard = number <= 99 || (number >= 1300 && number <= 1999);
    const entry = parseAclEntry(args[1]!, isStandard ? 'standard' : 'extended');
    if (entry) (config.accessLists[args[0]!] ??= []).push(entry);
  }
  return undefined;
}

function parseInterfaceLine(target: ParsedInterface, line: string, negated: boolean): void {
  const match = (pattern: RegExp): string[] | undefined => pattern.exec(line)?.slice(1);
  let args: string[] | undefined;

  if (match(/^shutdown$/i)) target.shutdown = !negated;
  else if (match(/^switchport$/i)) target.switchport = !negated;
  else if (match(/^switchport port-security$/i)) target.portSecurity = !negated;
  else if (match(/^ip dhcp snooping trust$/i)) target.dhcpSnoopingTrust = !negated;
  // Newer versions of IOS XE write "portfast edge".
  else if (match(/^spanning-tree portfast(\s+edge)?$/i)) target.portfast = !negated;
  else if (match(/^spanning-tree bpduguard enable$/i)) target.bpduGuard = !negated;
  else if (negated) {
    if (match(/^ip address/i)) delete target.address;
    else if (match(/^crypto map/i)) delete target.cryptoMap;
  } else if (match(/^ip address dhcp/i)) target.address = 'dhcp';
  else if ((args = match(/^ip address\s+([\d.]+)\s+([\d.]+)$/i))) target.address = { ip: args[0]!, mask: args[1]! };
  else if ((args = match(/^ip nat\s+(inside|outside)$/i))) target.nat = args[0]!.toLowerCase() as 'inside' | 'outside';
  else if ((args = match(/^ip access-group\s+(\S+)\s+(in|out)$/i))) {
    target.accessGroups.push({ list: args[0]!, direction: args[1]!.toLowerCase() as 'in' | 'out' });
  } else if ((args = match(/^encapsulation\s+dot1q\s+(\d+)(\s+native)?$/i))) {
    target.encapsulation = { vlan: Number(args[0]), native: args[1] !== undefined };
  } else if ((args = match(/^switchport mode\s+(access|trunk|dynamic)/i))) {
    target.mode = args[0]!.toLowerCase() as ParsedInterface['mode'];
  } else if ((args = match(/^switchport access vlan\s+(\d+)$/i))) target.accessVlan = Number(args[0]);
  else if ((args = match(/^crypto map\s+(\S+)$/i))) target.cryptoMap = args[0]!;
  else if ((args = match(/^switchport port-security maximum\s+(\d+)$/i))) target.portSecurityMaximum = Number(args[0]);
  else if ((args = match(/^channel-group\s+(\d+)\s+mode\s+(\S+)$/i))) {
    target.channelGroup = { number: Number(args[0]), mode: args[1]!.toLowerCase() };
  } else if ((args = match(/^switchport trunk native vlan\s+(\d+)$/i))) target.nativeVlan = Number(args[0]);
  else if ((args = match(/^switchport trunk allowed vlan\s+(.+)$/i))) {
    target.allowedVlans = applyAllowedVlans(target.allowedVlans, args[0]!.toLowerCase());
  }
}

function applyAllowedVlans(current: number[] | undefined, argument: string): number[] | undefined {
  if (argument === 'all') return undefined;
  if (argument === 'none') return [];
  const [, action, list] = /^(add|remove|except)?\s*(.+)$/.exec(argument)!;
  const vlans = parseVlanList(list!);
  if (action === 'add') return current && [...current, ...vlans];
  if (action === 'remove') return (current ?? ALL_VLANS).filter((vlan) => !vlans.includes(vlan));
  if (action === 'except') return ALL_VLANS.filter((vlan) => !vlans.includes(vlan));
  return vlans;
}

function parsePoolLine(pool: ParsedPool, line: string): void {
  const network = /^network\s+([\d.]+)\s+([\d.]+)$/i.exec(line);
  const router = /^default-router\s+([\d.]+)/i.exec(line);
  const dns = /^dns-server\s+(.+)$/i.exec(line);
  if (network) pool.network = { ip: network[1]!, mask: network[2]! };
  else if (router) pool.defaultRouter = router[1]!;
  else if (dns) pool.dns = dns[1]!.trim().split(/\s+/);
}

function parseOspfLine(ospf: ParsedOspf, line: string, negated: boolean): void {
  const passive = /^passive-interface\s+(.+)$/i.exec(line)?.[1];
  if (passive?.toLowerCase() === 'default') ospf.passiveDefault = !negated;
  else if (passive) ospf.passive[canonicalInterface(passive)] = !negated;
  if (negated) return;
  const network = /^network\s+([\d.]+)\s+([\d.]+)\s+area\s+(\S+)$/i.exec(line);
  const routerId = /^router-id\s+([\d.]+)$/i.exec(line);
  if (network) ospf.networks.push({ ip: network[1]!, wildcard: network[2]!, area: network[3]! });
  else if (routerId) ospf.routerId = routerId[1]!;
  else if (/^redistribute static\b.*\bsubnets\b/i.test(line)) ospf.redistributeStatic = true;
}

function parsePolicyLine(policy: ParsedIsakmpPolicy, line: string): void {
  // The running configuration shortens "encryption" to "encr".
  const encryption = /^encr(?:yption)?\s+(.+)$/.exec(line);
  const other = /^(hash|authentication|group)\s+(\S+)$/.exec(line);
  if (encryption) policy.encryption = encryption[1]!;
  else if (other) policy[other[1] as 'hash' | 'authentication' | 'group'] = other[2]!;
}

function parseCryptoMapLine(map: ParsedCryptoMap, line: string): void {
  const peer = /^set peer\s+([\d.]+)/i.exec(line);
  const transformSet = /^set transform-set\s+(\S+)/i.exec(line);
  const accessList = /^match address\s+(\S+)$/i.exec(line);
  if (peer) map.peers.push(peer[1]!);
  else if (transformSet) map.transformSet = transformSet[1]!;
  else if (accessList) map.accessList = accessList[1]!;
}

function parseVtyLine(vty: ParsedVty, line: string, negated: boolean): void {
  const accessClass = /^access-class\s+(\S+)\s+in\b/i.exec(line);
  const transport = /^transport input\s+(.+)$/i.exec(line);
  if (accessClass) {
    if (negated) delete vty.accessClassIn;
    else vty.accessClassIn = accessClass[1]!;
  } else if (transport && !negated) vty.transportInput = transport[1]!.toLowerCase().split(/\s+/);
}

/** Reads the table from "show vlan brief". Undefined if the text contains no such table. */
export function parseVlanBrief(text: string): Record<number, string> | undefined {
  const vlans: Record<number, string> = {};
  for (const line of cleanLines(text)) {
    const match = /^(\d{1,4})\s+(\S+)\s+(active|act\/\S+|suspended|sus\/\S+)/i.exec(line.trim());
    if (match) vlans[Number(match[1])] = match[2]!;
  }
  return Object.keys(vlans).length > 0 ? vlans : undefined;
}
