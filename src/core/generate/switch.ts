import { netmask, parseSubnet } from '../ip';
import {
  assignedPorts,
  bundlesOf,
  deviceOf,
  linksOf,
  managementZone,
  portLimit,
  rootCandidates,
  type Bundle,
  type Device,
  type ProjectFile,
  type Site,
} from '../model';
import { portsOf, profileOf } from '../profiles';
import { block, type ConfigBlock } from './blocks';
import { zoneMask } from './router';
import { aclBlocks, aclName, basicsBlock, dhcpBlocks, sshBlock } from './services';

export function switchBlocks(project: ProjectFile, site: Site, device: Device): ConfigBlock[] {
  const { features } = profileOf(device);
  const routesVlans = device.role === 'core';
  const blocks = [basicsBlock(site, device.hostname, project.project.domain), vlanBlock(site), ...spanningTreeBlocks(site, device), ...dhcpSnoopingBlocks(site)];
  if (routesVlans && features.needsIpRoutingCommand) blocks.push(block('ipRouting', ['ip routing']));

  for (const { link, own, peer } of linksOf(site, device.id)) {
    if (link.bundle !== undefined) continue;
    const peerName = deviceOf(site, peer.device).hostname;
    blocks.push(
      link.type === 'routed'
        ? transitBlock(site, own.port, peerName)
        : trunkBlock(site, own.port, peerName, features.needsTrunkEncapsulation),
    );
  }
  for (const bundle of bundlesOf(site, device.id)) {
    blocks.push(bundleBlock(site, bundle, features.needsTrunkEncapsulation));
  }
  blocks.push(...accessPortBlocks(site, device), ...unusedPortBlocks(site, device));

  if (routesVlans) {
    blocks.push(...sviBlocks(site), ...dhcpBlocks(site), ...aclBlocks(project, site));
    if (site.transit) blocks.push(block('routes', [`ip route 0.0.0.0 0.0.0.0 ${site.transit.routerAddress}`]));
  } else {
    blocks.push(...managementBlocks(site, device));
  }
  return [...blocks, sshBlock(site)];
}

function vlanBlock(site: Site): ConfigBlock {
  return block('vlans', [
    ...site.zones.flatMap((zone) => [`vlan ${zone.vlan}`, ` name ${zone.name}`]),
    `vlan ${site.vlans.parking}`,
    ' name PARKING',
    `vlan ${site.vlans.native}`,
    ' name NATIVE',
  ]);
}

/** Answers of DHCP servers are only accepted on trusted ports, see trunkBlock(). */
function dhcpSnoopingBlocks(site: Site): ConfigBlock[] {
  if (!site.dhcpSnooping || site.zones.length === 0) return [];
  return [
    block('dhcpSnooping', [
      'ip dhcp snooping',
      `ip dhcp snooping vlan ${zoneVlans(site)}`,
      // Routers discard requests with this extra information, unless a DHCP relay added it.
      'no ip dhcp snooping information option',
    ]),
  ];
}

const portSecurityLines = (maximum: number): string[] => [
  ' switchport port-security',
  ` switchport port-security maximum ${maximum}`,
  ' switchport port-security violation restrict',
];

const zoneVlans = (site: Site): string => site.zones.map((zone) => zone.vlan).sort((a, b) => a - b).join(',');

function trunkBlock(site: Site, port: string, peerName: string, needsEncapsulation: boolean): ConfigBlock {
  return block(
    'trunk',
    [
      `interface ${port}`,
      ` description Trunk to ${peerName}`,
      ...trunkLines(site, needsEncapsulation),
      ' no shutdown',
    ],
    port,
  );
}

const trunkLines = (site: Site, needsEncapsulation: boolean): string[] => [
  ...(needsEncapsulation ? [' switchport trunk encapsulation dot1q'] : []),
  ' switchport mode trunk',
  ` switchport trunk native vlan ${site.vlans.native}`,
  ` switchport trunk allowed vlan ${zoneVlans(site) || 'none'}`,
  ' switchport nonegotiate',
  ...(site.dhcpSnooping ? [' ip dhcp snooping trust'] : []),
];

/** All ports of an EtherChannel and the port channel itself need the same trunk settings. */
function bundleBlock(site: Site, { channel, ports, peer }: Bundle, needsEncapsulation: boolean): ConfigBlock {
  const description = ` description Bundle to ${deviceOf(site, peer).hostname}`;
  const trunk = trunkLines(site, needsEncapsulation);
  return block(
    'bundle',
    [
      ...ports.flatMap((port) => [
        `interface ${port}`,
        description,
        ...trunk,
        ` channel-group ${channel} mode active`,
        ' no shutdown',
      ]),
      `interface Port-channel${channel}`,
      description,
      ...trunk,
      ' no shutdown',
    ],
    `Port-channel${channel}`,
  );
}

/** The first two switches get a better (lower) priority than the default of 32768. */
const ROOT_PRIORITIES = [24576, 28672];

function spanningTreeBlocks(site: Site, device: Device): ConfigBlock[] {
  if (!site.spanningTree) return [];
  const priority = ROOT_PRIORITIES[rootCandidates(site).findIndex(({ id }) => id === device.id)];
  const vlans = zoneVlans(site);
  return [
    block('spanningTree', [
      'spanning-tree mode rapid-pvst',
      ...(priority && vlans ? [`spanning-tree vlan ${vlans} priority ${priority}`] : []),
    ]),
  ];
}

function transitBlock(site: Site, port: string, peerName: string): ConfigBlock {
  const transit = site.transit!;
  return block(
    'transit',
    [
      `interface ${port}`,
      ` description Transit to ${peerName}`,
      ' no switchport',
      ` ip address ${transit.switchAddress} ${netmask(parseSubnet(transit.subnet).prefix)}`,
      ' no shutdown',
    ],
    port,
  );
}

function interfaceCommand(prefix: string, from: number, to: number): string {
  return from === to ? `interface ${prefix}${from}` : `interface range ${prefix}${from} - ${to}`;
}

function accessPortBlocks(site: Site, device: Device): ConfigBlock[] {
  return site.portAssignments
    .filter((assignment) => assignment.device === device.id)
    .map(({ prefix, from, to, zone: zoneId }) => {
      const zone = site.zones.find((candidate) => candidate.id === zoneId)!;
      return block(
        'accessPorts',
        [
          interfaceCommand(prefix, from, to),
          ` description ${zone.name}`,
          ' switchport mode access',
          ` switchport access vlan ${zone.vlan}`,
          ...(site.portSecurity ? portSecurityLines(portLimit(zone)) : []),
          ...(site.spanningTree ? [' spanning-tree portfast', ' spanning-tree bpduguard enable'] : []),
          ' no shutdown',
        ],
        zone.name,
      );
    });
}

function unusedPortBlocks(site: Site, device: Device): ConfigBlock[] {
  const used = new Set([
    ...linksOf(site, device.id).map(({ own }) => own.port),
    ...site.portAssignments.filter((assignment) => assignment.device === device.id).flatMap(assignedPorts),
  ]);
  const ranges: { prefix: string; from: number; to: number }[] = [];
  for (const { name, prefix, number } of portsOf(profileOf(device))) {
    if (used.has(name)) continue;
    const last = ranges.at(-1);
    if (last?.prefix === prefix && last.to === number - 1) last.to = number;
    else ranges.push({ prefix, from: number, to: number });
  }
  return ranges.map(({ prefix, from, to }) =>
    block('unusedPorts', [
      interfaceCommand(prefix, from, to),
      ' description Unused',
      ' switchport mode access',
      ` switchport access vlan ${site.vlans.parking}`,
      ' shutdown',
    ]),
  );
}

function sviBlocks(site: Site): ConfigBlock[] {
  return site.zones.map((zone) =>
    block(
      'svi',
      [
        `interface Vlan${zone.vlan}`,
        ` description ${zone.name}`,
        ` ip address ${zone.gateway} ${zoneMask(zone)}`,
        ` ip access-group ${aclName(zone)} in`,
        ' no shutdown',
      ],
      zone.name,
    ),
  );
}

function managementBlocks(site: Site, device: Device): ConfigBlock[] {
  const zone = managementZone(site);
  if (!zone || !device.managementIp) return [];
  return [
    block('managementAddress', [
      `interface Vlan${zone.vlan}`,
      ` description ${zone.name}`,
      ` ip address ${device.managementIp} ${zoneMask(zone)}`,
      ' no shutdown',
    ]),
    block('defaultGateway', [`ip default-gateway ${zone.gateway}`]),
  ];
}
