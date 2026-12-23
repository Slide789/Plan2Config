import type { ProjectFile, Site } from '../model';
import { FINDING_VARIANTS, type FindingCode } from './findings';

/** Checks of optional functions. They only count if the plan uses the function. */
const OPTIONAL: Partial<Record<FindingCode, (site: Site, project: ProjectFile) => boolean>> = {
  P10: (_site, { sites }) => sites.length > 1,
  C15: (_site, { siteLinks }) => siteLinks.some(({ type }) => type === 'line'),
  C16: (_site, { siteLinks }) => siteLinks.some(({ type }) => type === 'vpn'),
  P08: (site) => site.portSecurity === true,
  C11: (site) => site.portSecurity === true,
  C12: (site) => site.dhcpSnooping === true,
  C13: (site) => site.links.some((link) => link.bundle !== undefined),
  C14: (site) => site.spanningTree === true,
};

/** All checks that apply to this plan, so that a report does not list what was not checked. */
export const activeChecks = (project: ProjectFile): FindingCode[] =>
  (Object.keys(FINDING_VARIANTS) as FindingCode[]).filter((code) => {
    const isUsed = OPTIONAL[code];
    return !isUsed || project.sites.some((site) => isUsed(site, project));
  });
