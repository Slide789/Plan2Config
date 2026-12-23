import { useCallback, useMemo, useState } from 'react';
import { generateConfigs, type DeviceConfig } from '../core/generate';
import { siteOf, type ProjectFile, type Site } from '../core/model';
import { proposeProject, replan, updateSite } from '../core/planner';
import { checkConfigs, checkPlan, readDevice, type Finding } from '../core/verify';

/** A small office network as a starting point. Every value can be changed. */
export const starterProject = (): ProjectFile =>
  proposeProject({
    name: 'My network',
    domain: 'example.internal',
    supernet: '10.10.0.0/16',
    wan: { type: 'dhcp' },
    zones: [
      { name: 'OFFICE', role: 'user', hosts: 20, wiredPorts: 12 },
      { name: 'GUEST', role: 'guest', hosts: 30, wiredPorts: 2 },
      { name: 'MGMT', role: 'management', hosts: 5, wiredPorts: 2 },
    ],
    access: [{ from: 'mgmt', to: 'office', mode: 'oneWay' }],
    devices: { 'isr-1941': 1, 'c2960-24tt': 1 },
  });

export interface ProjectState {
  project: ProjectFile;
  /** The site that is being edited. */
  site: Site;
  selectSite: (id: string) => void;
  planFindings: Finding[];
  /** Empty as long as the plan contains errors. */
  configs: DeviceConfig[];
  configFindings: Finding[];
  setProject: (project: ProjectFile) => void;
  setDetails: (details: Partial<ProjectFile['project']>) => void;
  /** Replaces the site as it is. */
  setSite: (site: Site) => void;
  /** Changes a copy of the site. Suggested values follow the change. */
  editSite: (change: (draft: Site) => void) => void;
}

export interface StepProps extends ProjectState {
  /** The step in which a problem of the plan can be fixed. */
  stepLink: (finding: Finding) => { title: string; open: () => void };
  /** Selects a site and opens its zones. */
  openSite: (id: string) => void;
}

export function useProject(): ProjectState {
  const [project, setProject] = useState(starterProject);

  const [selected, selectSite] = useState('');
  // The selected site may have been removed or belong to a file that is no longer open.
  const site = project.sites.find(({ id }) => id === selected) ?? siteOf(project);
  const siteId = site.id;

  const setSite = useCallback((changed: Site) => setProject((current) => updateSite(current, changed)), []);
  const editSite = useCallback(
    (change: (draft: Site) => void) =>
      setProject((current) => {
        const before = current.sites.find(({ id }) => id === siteId);
        if (!before) return current;
        const draft = structuredClone(before);
        change(draft);
        return updateSite(current, replan(before, draft));
      }),
    [siteId],
  );
  const setDetails = useCallback(
    (details: Partial<ProjectFile['project']>) =>
      setProject((current) => ({ ...current, project: { ...current.project, ...details } })),
    [],
  );

  // Configurations are never stored, they are always derived from the plan.
  const derived = useMemo(() => {
    const planFindings = checkPlan(project);
    if (planFindings.some(({ severity }) => severity === 'error')) {
      return { planFindings, configs: [], configFindings: [] };
    }
    const configs = generateConfigs(project);
    const states = Object.fromEntries(configs.map(({ device, text }) => [device.id, readDevice(text)]));
    return { planFindings, configs, configFindings: checkConfigs(project, states) };
  }, [project]);

  return { project, site, selectSite, ...derived, setProject, setDetails, setSite, editSite };
}
