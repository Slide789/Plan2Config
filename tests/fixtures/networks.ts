import { siteOf, type ProjectFile } from '../../src/core/model';
import { addSite, proposeProject, replan, setDeviceCount, setDoubleLinks, setSiteAccess, updateSite, type PlanInput } from '../../src/core/planner';

const shared = {
  domain: 'example.internal',
  supernet: '10.10.0.0/16',
  wan: { type: 'static', address: '203.0.113.2/30', gateway: '203.0.113.1' },
} as const;

/** The three acceptance networks from section 10 of docs/PLAN.md, then networks with optional functions. */
export const NETWORK_INPUTS: Record<'small' | 'medium' | 'large' | 'protected' | 'redundant' | 'sites' | 'vpn', PlanInput> = {
  small: {
    ...shared,
    name: 'Demo Small',
    zones: [
      { name: 'OFFICE', role: 'user', hosts: 20, wiredPorts: 8 },
      { name: 'TECH', role: 'user', hosts: 15, wiredPorts: 8 },
      { name: 'GUEST', role: 'guest', hosts: 60, wiredPorts: 4 },
      { name: 'MGMT', role: 'management', hosts: 5, wiredPorts: 2 },
    ],
    access: [
      { from: 'office', to: 'tech', mode: 'both' },
      { from: 'mgmt', to: 'office', mode: 'oneWay' },
      { from: 'mgmt', to: 'tech', mode: 'oneWay' },
    ],
    devices: { 'isr-1941': 1, 'c2960-24tt': 1 },
  },
  medium: {
    ...shared,
    name: 'Demo Medium',
    zones: [
      { name: 'OFFICE', role: 'user', hosts: 40, wiredPorts: 30 },
      { name: 'TECH', role: 'user', hosts: 20, wiredPorts: 12 },
      { name: 'GUEST', role: 'guest', hosts: 80, wiredPorts: 4 },
      { name: 'SERVER', role: 'server', hosts: 10, wiredPorts: 6 },
      { name: 'MGMT', role: 'management', hosts: 5, wiredPorts: 2 },
    ],
    access: [
      { from: 'office', to: 'server', mode: 'oneWay' },
      { from: 'tech', to: 'server', mode: 'both' },
      { from: 'mgmt', to: 'server', mode: 'oneWay' },
    ],
    devices: { 'isr-2911': 1, 'c2960-24tt': 3 },
  },
  large: {
    ...shared,
    name: 'Demo Large',
    mode: 'compact',
    wan: { type: 'dhcp' },
    zones: [
      { name: 'OFFICE', role: 'user', hosts: 120, wiredPorts: 24 },
      { name: 'GUEST', role: 'guest', hosts: 300, wiredPorts: 6 },
      { name: 'SERVER', role: 'server', hosts: 20, wiredPorts: 12 },
      { name: 'MGMT', role: 'management', hosts: 5, wiredPorts: 2 },
    ],
    access: [
      { from: 'office', to: 'server', mode: 'both' },
      { from: 'mgmt', to: 'server', mode: 'oneWay' },
      { from: 'mgmt', to: 'office', mode: 'oneWay' },
    ],
    devices: { 'isr-4321': 1, 'c3650-24ps': 1, 'c2960-24tt': 2 },
  },
  protected: {
    ...shared,
    name: 'Demo Protected',
    zones: [
      { name: 'OFFICE', role: 'user', hosts: 12, wiredPorts: 16 },
      { name: 'GUEST', role: 'guest', hosts: 30, wiredPorts: 2 },
      { name: 'MGMT', role: 'management', hosts: 2, wiredPorts: 3 },
    ],
    access: [{ from: 'mgmt', to: 'office', mode: 'oneWay' }],
    devices: { 'isr-1941': 1, 'c2960-24tt': 2 },
  },
  redundant: {
    ...shared,
    name: 'Demo Redundant',
    zones: [
      { name: 'OFFICE', role: 'user', hosts: 12, wiredPorts: 16 },
      { name: 'SERVER', role: 'server', hosts: 4, wiredPorts: 4 },
      { name: 'MGMT', role: 'management', hosts: 2, wiredPorts: 3 },
    ],
    access: [
      { from: 'office', to: 'server', mode: 'oneWay' },
      { from: 'mgmt', to: 'server', mode: 'oneWay' },
    ],
    devices: { 'isr-2911': 1, 'c3560-24ps': 1, 'c2960-24tt': 2 },
  },
  sites: {
    ...shared,
    name: 'Demo Sites',
    zones: [
      { name: 'OFFICE', role: 'user', hosts: 12, wiredPorts: 12 },
      { name: 'SERVER', role: 'server', hosts: 4, wiredPorts: 4 },
      { name: 'MGMT', role: 'management', hosts: 2, wiredPorts: 2 },
    ],
    access: [
      { from: 'office', to: 'server', mode: 'oneWay' },
      { from: 'mgmt', to: 'server', mode: 'oneWay' },
    ],
    devices: { 'isr-2911': 1, 'c2960-24tt': 1 },
  },
  vpn: {
    ...shared,
    name: 'Demo VPN',
    zones: [
      { name: 'OFFICE', role: 'user', hosts: 12, wiredPorts: 12 },
      { name: 'SERVER', role: 'server', hosts: 4, wiredPorts: 4 },
      { name: 'MGMT', role: 'management', hosts: 2, wiredPorts: 2 },
    ],
    access: [
      { from: 'office', to: 'server', mode: 'oneWay' },
      { from: 'mgmt', to: 'server', mode: 'oneWay' },
    ],
    devices: { 'isr-1941': 1, 'c2960-24tt': 1 },
  },
};

export type NetworkName = keyof typeof NETWORK_INPUTS;
export const NETWORK_NAMES = Object.keys(NETWORK_INPUTS) as NetworkName[];

/** A branch, by default with a layer 3 switch. The 2911 has a port for a line, the 1941 uses a VPN. Its office may use the servers of the first site. */
function withBranch(project: ProjectFile, hasCore = true): ProjectFile {
  const connected = addSite(project, () => 'Branch');
  const branch = setDeviceCount(connected.sites[1]!, 'c3560-24ps', hasCore ? 1 : 0);
  return setSiteAccess(
    updateSite(connected, branch),
    { site: 'br1', zone: 'office' },
    { site: 'hq', zone: 'server' },
    true,
  );
}

const OPTIONS: Partial<Record<NetworkName, (project: ProjectFile) => ProjectFile>> = {
  protected: (project) =>
    updateSite(project, replan(siteOf(project), { ...siteOf(project), portSecurity: true, dhcpSnooping: true })),
  redundant: (project) => updateSite(project, setDoubleLinks({ ...siteOf(project), spanningTree: true }, true)),
  sites: withBranch,
  vpn: (project) => withBranch(project, false),
};

export function network(name: NetworkName): ProjectFile {
  const project = proposeProject(NETWORK_INPUTS[name]);
  const change = OPTIONS[name];
  return change ? change(project) : project;
}
