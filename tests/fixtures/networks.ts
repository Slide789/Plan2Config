import { proposeProject, type PlanInput } from '../../src/core/planner';

const shared = {
  domain: 'example.internal',
  supernet: '10.10.0.0/16',
  wan: { type: 'static', address: '203.0.113.2/30', gateway: '203.0.113.1' },
} as const;

/** The three acceptance networks from section 10 of docs/PLAN.md. */
export const NETWORK_INPUTS: Record<'small' | 'medium' | 'large', PlanInput> = {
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
};

export type NetworkName = keyof typeof NETWORK_INPUTS;
export const NETWORK_NAMES = Object.keys(NETWORK_INPUTS) as NetworkName[];
export const network = (name: NetworkName) => proposeProject(NETWORK_INPUTS[name]);
