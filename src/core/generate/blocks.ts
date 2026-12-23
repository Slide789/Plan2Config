/** Every topic has an explanation in the language files under explain.<topic>. */
export const TOPICS = [
  'basics',
  'vlans',
  'ipRouting',
  'wan',
  'routerTrunk',
  'subinterface',
  'nativeSubinterface',
  'transit',
  'siteLine',
  'svi',
  'spanningTree',
  'trunk',
  'bundle',
  'accessPorts',
  'dhcpSnooping',
  'unusedPorts',
  'managementAddress',
  'defaultGateway',
  'dhcp',
  'acl',
  'nat',
  'natVpn',
  'routes',
  'ospf',
  'vpn',
  'vpnPeer',
  'vpnPort',
  'ssh',
] as const;

export type Topic = (typeof TOPICS)[number];

/** Some consecutive lines of a configuration that belong together. */
export interface ConfigBlock {
  topic: Topic;
  /** Zone or port the block is about, to tell blocks with the same topic apart. */
  subject?: string;
  lines: string[];
}

export function block(topic: Topic, lines: string[], subject?: string): ConfigBlock {
  return { topic, lines, ...(subject === undefined ? {} : { subject }) };
}

/** Joins all blocks to a text that can be pasted in global configuration mode. */
export const toText = (blocks: ConfigBlock[]): string =>
  `${blocks.map(({ lines }) => lines.join('\n')).join('\n!\n')}\n!\nend\n`;
