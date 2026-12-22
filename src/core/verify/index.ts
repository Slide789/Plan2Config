import { siteOf, type ProjectFile } from '../model';
import type { Finding } from './findings';
import { checkAddressing } from './plan-addressing';
import { checkTopology } from './plan-topology';

export * from './findings';

export function checkPlan(project: ProjectFile): Finding[] {
  const site = siteOf(project);
  return [...checkAddressing(site), ...checkTopology(site)];
}
