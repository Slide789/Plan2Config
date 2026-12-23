import { type ProjectFile, type Site, vpnPeersOf, wanPort } from '../model';
import { block, type ConfigBlock } from './blocks';
import { aclNet } from './services';

/**
 * Tunnels through the internet. Packet Tracer supports nothing stronger than group 5 and SHA-1.
 * The key is a secret and therefore belongs to the manual steps.
 */
export function vpnBlocks(project: ProjectFile, site: Site): ConfigBlock[] {
  const peers = vpnPeersOf(project, site);
  if (peers.length === 0) return [];
  return [
    block('vpn', [
      'crypto isakmp policy 10',
      ' encryption aes',
      ' hash sha',
      ' authentication pre-share',
      ' group 5',
      '!',
      'crypto ipsec transform-set VPN-SET esp-aes esp-sha-hmac',
    ]),
    ...peers.map(({ peer, address }, index) => {
      const list = `VPN-${peer.id.toUpperCase()}`;
      return block(
        'vpnPeer',
        [
          `ip access-list extended ${list}`,
          ` permit ip ${aclNet(site.addressing.supernet)} ${aclNet(peer.addressing.supernet)}`,
          '!',
          `crypto map VPN-MAP ${(index + 1) * 10} ipsec-isakmp`,
          ` set peer ${address}`,
          ' set transform-set VPN-SET',
          ` match address ${list}`,
        ],
        peer.name,
      );
    }),
    block('vpnPort', [`interface ${wanPort(site)}`, ' crypto map VPN-MAP']),
  ];
}
