import { overlaps, parseSubnet } from '../ip';
import { gatewayRouter, linesOf, siteLinksOf, type ProjectFile } from '../model';
import { finding, type Finding } from './findings';

/** P10: the sites cannot be connected as planned. */
export function checkSites(project: ProjectFile): Finding[] {
  const findings: Finding[] = [];
  const { sites, siteLinks } = project;
  const rangeOf = (site: (typeof sites)[number]) => site.addressing.supernet;

  sites.forEach((site, index) => {
    for (const other of sites.slice(index + 1)) {
      const params = { site: site.name, other: other.name };
      if (overlaps(parseSubnet(rangeOf(site)), parseSubnet(rangeOf(other)))) {
        const ranges = { range: rangeOf(site), otherRange: rangeOf(other) };
        findings.push(finding('P10', 'overlap', 'error', { ...params, ...ranges }));
      }
      if (site.wan.type === 'static' && other.wan.type === 'static') {
        const address = site.wan.address.split('/')[0]!;
        if (address === other.wan.address.split('/')[0]) {
          findings.push(finding('P10', 'sameAddress', 'error', { ...params, address }));
        }
      }
    }
    if (siteLinksOf(project, site.id).length === 0) {
      findings.push(finding('P10', 'notConnected', 'hint', { site: site.name }));
    }
    for (const { port, peer } of linesOf(project, site)) {
      const device = gatewayRouter(site)?.hostname;
      if (device && !port) findings.push(finding('P10', 'noPort', 'error', { device, peer: peer.name }));
    }
  });

  siteLinks.forEach(({ subnet }, index) => {
    const others = [...sites.map(rangeOf), ...siteLinks.slice(index + 1).map((link) => link.subnet)];
    if (others.some((other) => overlaps(parseSubnet(subnet), parseSubnet(other)))) {
      findings.push(finding('P10', 'lineSubnet', 'error', { subnet }));
    }
  });
  return findings;
}
