/** The meaning of a configuration, independent of order and spelling of the commands. */
export interface ParsedConfig {
  hostname?: string;
  ipRouting: boolean;
  defaultGateway?: string;
  /** Key: canonical interface name. */
  interfaces: Record<string, ParsedInterface>;
  /** VLANs that exist on the device. Key: VLAN ID, value: name. */
  vlans: Record<number, string>;
  /** False if the text contained no information about VLANs, which is normal in VTP server mode. */
  vlansKnown: boolean;
  dhcpSnooping: { enabled: boolean; vlans: number[]; option82: boolean };
  /** Key of priorities: VLAN ID. */
  spanningTree: { mode?: string; priorities: Record<number, number> };
  dhcpPools: ParsedPool[];
  dhcpExcluded: { from: string; to: string }[];
  /** Key: name or number. Existing but empty lists are possible. */
  accessLists: Record<string, AclEntry[]>;
  natRules: { accessList: string; outside: string; overload: boolean }[];
  routes: { network: string; mask: string; target: string }[];
  ospf?: ParsedOspf;
  isakmpPolicies: ParsedIsakmpPolicy[];
  /** Key: name, value: methods such as esp-aes. */
  transformSets: Record<string, string[]>;
  cryptoMaps: ParsedCryptoMap[];
  vtyLines: ParsedVty[];
}

/** Values that are missing in the text have the default of the devices. */
export interface ParsedIsakmpPolicy {
  encryption: string;
  hash: string;
  authentication: string;
  group: string;
}

/** One numbered entry of a crypto map. */
export interface ParsedCryptoMap {
  name: string;
  peers: string[];
  transformSet?: string;
  accessList?: string;
}

export interface ParsedOspf {
  routerId?: string;
  networks: { ip: string; wildcard: string; area: string }[];
  redistributeStatic: boolean;
  passiveDefault: boolean;
  /** Exceptions from passiveDefault. */
  passive: Record<string, boolean>;
}

export interface ParsedInterface {
  name: string;
  shutdown: boolean;
  address?: { ip: string; mask: string } | 'dhcp';
  nat?: 'inside' | 'outside';
  accessGroups: { list: string; direction: 'in' | 'out' }[];
  encapsulation?: { vlan: number; native: boolean };
  /** False after "no switchport". */
  switchport: boolean;
  mode?: 'access' | 'trunk' | 'dynamic';
  accessVlan?: number;
  nativeVlan?: number;
  /** Undefined means that all VLANs are allowed. */
  allowedVlans?: number[];
  portSecurity?: boolean;
  /** Undefined means 1, the default of the devices. */
  portSecurityMaximum?: number;
  dhcpSnoopingTrust?: boolean;
  channelGroup?: { number: number; mode: string };
  portfast?: boolean;
  bpduGuard?: boolean;
  cryptoMap?: string;
}

export interface ParsedPool {
  name: string;
  network?: { ip: string; mask: string };
  defaultRouter?: string;
  dns: string[];
}

export interface ParsedVty {
  from: number;
  to: number;
  accessClassIn?: string;
  /** Undefined if the command is missing, then the default of the device applies. */
  transportInput?: string[];
}

/** Address and wildcard mask, 0.0.0.0/255.255.255.255 stands for "any". */
export interface AclAddress {
  ip: string;
  wildcard: string;
}

export interface PortMatch {
  operator: 'eq' | 'neq' | 'gt' | 'lt' | 'range';
  ports: number[];
}

export interface AclEntry {
  action: 'permit' | 'deny';
  protocol: string;
  source: AclAddress;
  sourcePort?: PortMatch;
  destination: AclAddress;
  destinationPort?: PortMatch;
  established?: boolean;
  icmpType?: string;
  /** Set if the line contains something the parser does not understand. */
  unsupported?: string;
}
