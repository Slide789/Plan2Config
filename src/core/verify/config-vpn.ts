import { parseSubnet, sizeOf } from '../ip';
import { vpnPeersOf, wanPort, type Device, type ProjectFile, type Site } from '../model';
import type { ParsedConfig } from '../parse';
import { evaluate } from './acl';
import { sampleHosts } from './context';
import { finding, type Finding } from './findings';

const INTERNET_HOST = parseSubnet('198.51.100.0/24').network + 7;

/** The plan has fixed methods. Both routers have to use the same ones, otherwise there is no tunnel. */
function usesPlannedMethods(config: ParsedConfig, transformSet: string | undefined): boolean {
  const policy = config.isakmpPolicies.some(
    ({ encryption, hash, authentication, group }) =>
      encryption === 'aes' && hash === 'sha' && authentication === 'pre-share' && group === '5',
  );
  const transforms = config.transformSets[transformSet ?? ''] ?? [];
  return policy && transforms.join(' ') === 'esp-aes esp-sha-hmac';
}

/** C16: the tunnel to another site does not come up or some traffic does not go through it. */
export function checkVpn(project: ProjectFile, site: Site, device: Device, config: ParsedConfig): Finding[] {
  const port = wanPort(site) ?? '';
  const map = config.interfaces[port]?.cryptoMap;
  const natList = config.natRules.find(({ outside }) => outside === port)?.accessList;
  const peers = vpnPeersOf(project, site);
  const params = { device: device.hostname, port };
  if (peers.length > 0 && !map) return [finding('C16', 'notApplied', 'error', params, device.id)];

  return peers.flatMap(({ peer, address = '' }) => {
    const report = (variant: 'peer' | 'traffic' | 'nat', extra: Finding['params'] = {}) =>
      finding('C16', variant, 'error', { ...params, peer: peer.name, address, ...extra }, device.id);
    const entry = config.cryptoMaps.find((candidate) => candidate.name === map && candidate.peers.includes(address));
    if (!entry) return [report('peer')];

    const findings: Finding[] = [];
    if (!usesPlannedMethods(config, entry.transformSet)) {
      findings.push(finding('C16', 'methods', 'warning', { ...params, peer: peer.name }, device.id));
    }
    const list = config.accessLists[entry.accessList ?? ''];
    const isEncrypted = (source: number, destination: number) =>
      list !== undefined && evaluate(list, { protocol: 'tcp', source, destination }) === 'permit';
    const own = parseSubnet(site.addressing.supernet);
    const pairs = site.zones.flatMap((from) =>
      peer.zones.flatMap((to) =>
        sampleHosts(from).flatMap((source) => sampleHosts(to).map((destination) => ({ from, source, destination }))),
      ),
    );
    const isComplete = pairs.every(({ source, destination }) => isEncrypted(source, destination));
    if (!isComplete || isEncrypted(own.network + sizeOf(own.prefix) / 2, INTERNET_HOST)) {
      findings.push(report('traffic', { list: entry.accessList ?? '-' }));
    }
    const natEntries = natList === undefined ? undefined : config.accessLists[natList];
    const isTranslated = pairs.some(
      ({ source, destination }) =>
        natEntries !== undefined && evaluate(natEntries, { protocol: 'tcp', source, destination }) === 'permit',
    );
    if (isTranslated) findings.push(report('nat', { list: natList! }));
    return findings;
  });
}
