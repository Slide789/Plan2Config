import { readFileSync } from 'node:fs';
import { loadProject, siteOf, type ProjectFile, type Site } from '../../src/core/model';

export const readFixture = (name: string): string => readFileSync(new URL(name, import.meta.url), 'utf8');

/** The example from section 6 of docs/PLAN.md. Every call returns a fresh copy. */
export function exampleProject(change?: (site: Site) => void): ProjectFile {
  const result = loadProject(readFixture('plan-example.json'));
  if (!result.ok) throw new Error(result.details.join('\n'));
  change?.(siteOf(result.project));
  return result.project;
}

export const withSite = (project: ProjectFile, site: Site): ProjectFile => ({ ...project, sites: [site] });
