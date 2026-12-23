// Services of the device that routes between the VLANs, plus NAT and SSH.
import { firstHost, formatIp, lastHost, netmask, parseIp, parseSubnet, wildcard } from '../ip';
import { hasRemoteAccess, managementZone, remoteRules, vpnPeersOf, wanPort, type ProjectFile, type Site, type Zone } from '../model';
import { block, type ConfigBlock } from './blocks';

/** Subnet and wildcard mask as used in access lists, for example "10.10.10.0 0.0.0.255". */
export function aclNet(subnetText: string): string {
  const subnet = parseSubnet(subnetText);
  return `${formatIp(subnet.network)} ${wildcard(subnet.prefix)}`;
}

export const aclName = (zone: Zone): string => `${zone.name}-IN`;

export function dhcpBlocks(site: Site): ConfigBlock[] {
  return site.zones.flatMap((zone) => {
    if (!zone.dhcp.enabled) return [];
    const subnet = parseSubnet(zone.subnet);
    const start = parseIp(zone.dhcp.start);
    const end = parseIp(zone.dhcp.end);
    // IOS assigns the whole network, so everything outside the range has to be excluded.
    const excluded: [number, number][] = [];
    if (start > firstHost(subnet)) excluded.push([firstHost(subnet), start - 1]);
    if (end < lastHost(subnet)) excluded.push([end + 1, lastHost(subnet)]);
    const fixed = [zone.gateway];
    if (managementZone(site)?.id === zone.id) {
      fixed.push(...site.devices.flatMap((device) => device.managementIp ?? []));
    }
    for (const address of fixed.map(parseIp)) {
      if (address >= start && address <= end) excluded.push([address, address]);
    }
    return block(
      'dhcp',
      [
        ...excluded.map(
          ([from, to]) => `ip dhcp excluded-address ${formatIp(from)}${from === to ? '' : ` ${formatIp(to)}`}`,
        ),
        `ip dhcp pool ${zone.name}`,
        ` network ${formatIp(subnet.network)} ${netmask(subnet.prefix)}`,
        ` default-router ${zone.gateway}`,
        ` dns-server ${zone.dhcp.dns.join(' ')}`,
      ],
      zone.name,
    );
  });
}

/** One inbound access list per zone. The first matching line decides. */
export function aclBlocks(project: ProjectFile, site: Site): ConfigBlock[] {
  return site.zones.map((zone) => {
    const own = aclNet(zone.subnet);
    const lines = [`ip access-list extended ${aclName(zone)}`];
    if (zone.dhcp.enabled) lines.push(' permit udp any eq 68 any eq 67');
    lines.push(` permit icmp ${own} host ${zone.gateway}`);
    if (site.ssh && zone.role === 'management') {
      // Without these lines the last deny would also block SSH to the devices themselves.
      lines.push(` permit tcp ${own} host ${zone.gateway} eq 22`);
      if (site.transit) lines.push(` permit tcp ${own} host ${site.transit.routerAddress} eq 22`);
    }

    const replies: string[] = [];
    const allow = (other: Zone, mayStart: boolean) => {
      const net = aclNet(other.subnet);
      if (mayStart) lines.push(` permit ip ${own} ${net}`);
      // Access lists do not remember connections. Only replies may go back.
      else replies.push(` permit tcp ${own} ${net} established`, ` permit icmp ${own} ${net} echo-reply`);
    };
    for (const rule of site.access) {
      const otherId = rule.from === zone.id ? rule.to : rule.to === zone.id ? rule.from : undefined;
      const other = site.zones.find((candidate) => candidate.id === otherId);
      if (other) allow(other, rule.mode === 'both' || rule.from === zone.id);
    }
    for (const rule of remoteRules(project, site, zone)) allow(rule.zone, rule.mayStart);

    // Own site first, then all other sites.
    const internal = [site, ...project.sites.filter((other) => other !== site)];
    lines.push(...replies, ...internal.map(({ addressing }) => ` deny ip ${own} ${aclNet(addressing.supernet)}`));
    if (zone.internet) lines.push(` permit ip ${own} any`);
    return block('acl', lines, zone.name);
  });
}

export function natBlocks(project: ProjectFile, site: Site): ConfigBlock[] {
  const zones = site.zones.filter((zone) => zone.internet);
  if (zones.length === 0) return [];
  const rule = `ip nat inside source list NAT-INSIDE interface ${wanPort(site)} overload`;
  const peers = vpnPeersOf(project, site);
  if (peers.length > 0) {
    const own = aclNet(site.addressing.supernet);
    return [
      block('natVpn', [
        'ip access-list extended NAT-INSIDE',
        // Translated packets would not match the access list of the tunnel.
        ...peers.map(({ peer }) => ` deny ip ${own} ${aclNet(peer.addressing.supernet)}`),
        ...zones.map((zone) => ` permit ip ${aclNet(zone.subnet)} any`),
        '!',
        rule,
      ]),
    ];
  }
  return [
    block('nat', [
      'ip access-list standard NAT-INSIDE',
      ...zones.map((zone) => ` permit ${aclNet(zone.subnet)}`),
      '!',
      rule,
    ]),
  ];
}

export function basicsBlock(site: Site, hostname: string, domain: string): ConfigBlock {
  return block('basics', [
    `hostname ${hostname}`,
    'service password-encryption',
    'no ip domain-lookup',
    // Only the SSH key needs the domain name.
    ...(site.ssh ? [`ip domain-name ${domain}`] : []),
  ]);
}

/** Remote access: SSH only, and only from the management zones. Otherwise it is off. */
export function sshBlock(site: Site): ConfigBlock {
  if (!hasRemoteAccess(site)) {
    return block('ssh', ['line vty 0 15', ' login local', ' transport input none']);
  }
  const zones = site.zones.filter((zone) => zone.role === 'management');
  return block('ssh', [
    'ip access-list standard SSH-ACCESS',
    ...zones.map((zone) => ` permit ${aclNet(zone.subnet)}`),
    '!',
    'line vty 0 15',
    ' access-class SSH-ACCESS in',
    ' login local',
    ' transport input ssh',
  ]);
}
