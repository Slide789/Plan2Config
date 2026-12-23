import type { Site } from '../model';
import { FINDING_VARIANTS, type FindingCode } from './findings';

/** Checks of optional functions. They only count if the plan uses the function. */
const OPTIONAL: Partial<Record<FindingCode, (site: Site) => boolean>> = {
  P08: (site) => site.portSecurity === true,
  C11: (site) => site.portSecurity === true,
  C12: (site) => site.dhcpSnooping === true,
  C13: (site) => site.links.some((link) => link.bundle !== undefined),
  C14: (site) => site.spanningTree === true,
};

/** All checks that apply to this plan, so that a report does not list what was not checked. */
export const activeChecks = (site: Site): FindingCode[] =>
  (Object.keys(FINDING_VARIANTS) as FindingCode[]).filter((code) => OPTIONAL[code]?.(site) ?? true);
