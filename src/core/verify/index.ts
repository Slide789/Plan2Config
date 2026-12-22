import { siteOf, type ProjectFile } from '../model';
import type { Finding } from './findings';
import { checkAddressing } from './plan-addressing';

export * from './findings';

export function checkPlan(project: ProjectFile): Finding[] {
  return checkAddressing(siteOf(project));
}
