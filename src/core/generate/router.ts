import { formatIp, netmask, parseInterfaceAddress, parseSubnet } from '../ip';
import { deviceOf, linksOf, wanPort, type Device, type Site, type Zone } from '../model';
import { block, type ConfigBlock } from './blocks';
import { aclBlocks, aclName, basicsBlock, dhcpBlocks, natBlocks, sshBlock } from './services';

export const zoneMask = (zone: Zone): string => netmask(parseSubnet(zone.subnet).prefix);

export function routerBlocks(site: Site, device: Device, domain: string): ConfigBlock[] {
  const blocks = [basicsBlock(site, device.hostname, domain), wanBlock(site)];
  const routesVlans = !site.devices.some((candidate) => candidate.role === 'core');

  for (const { own, peer } of linksOf(site, device.id)) {
    const peerName = deviceOf(site, peer.device).hostname;
    blocks.push(...(routesVlans ? routerOnAStick(site, own.port, peerName) : [transitBlock(site, own.port, peerName)]));
  }
  if (routesVlans) blocks.push(...dhcpBlocks(site), ...aclBlocks(site));
  blocks.push(...natBlocks(site), ...routeBlocks(site), sshBlock(site));
  return blocks;
}

function wanBlock(site: Site): ConfigBlock {
  const port = wanPort(site);
  const lines = [`interface ${port}`, ' description WAN'];
  if (site.wan.type === 'static') {
    const { address, subnet } = parseInterfaceAddress(site.wan.address);
    lines.push(` ip address ${formatIp(address)} ${netmask(subnet.prefix)}`);
  } else {
    lines.push(' ip address dhcp');
  }
  return block('wan', [...lines, ' ip nat outside', ' no shutdown'], port);
}

function routerOnAStick(site: Site, port: string, peerName: string): ConfigBlock[] {
  return [
    block('routerTrunk', [`interface ${port}`, ` description Trunk to ${peerName}`, ' no ip address', ' no shutdown'], port),
    ...site.zones.map((zone) =>
      block(
        'subinterface',
        [
          `interface ${port}.${zone.vlan}`,
          ` description ${zone.name}`,
          ` encapsulation dot1Q ${zone.vlan}`,
          ` ip address ${zone.gateway} ${zoneMask(zone)}`,
          ...(zone.internet ? [' ip nat inside'] : []),
          ` ip access-group ${aclName(zone)} in`,
        ],
        zone.name,
      ),
    ),
    block('nativeSubinterface', [
      `interface ${port}.${site.vlans.native}`,
      ' description Unused native VLAN',
      ` encapsulation dot1Q ${site.vlans.native} native`,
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
      ` ip address ${transit.routerAddress} ${netmask(parseSubnet(transit.subnet).prefix)}`,
      ' ip nat inside',
      ' no shutdown',
    ],
    port,
  );
}

function routeBlocks(site: Site): ConfigBlock[] {
  const routes: string[] = [];
  // With DHCP the provider also supplies the default route.
  if (site.wan.type === 'static') routes.push(`ip route 0.0.0.0 0.0.0.0 ${site.wan.gateway}`);
  if (site.transit) {
    for (const zone of site.zones) {
      const { network, prefix } = parseSubnet(zone.subnet);
      routes.push(`ip route ${formatIp(network)} ${netmask(prefix)} ${site.transit.switchAddress}`);
    }
  }
  return routes.length > 0 ? [block('routes', routes)] : [];
}
