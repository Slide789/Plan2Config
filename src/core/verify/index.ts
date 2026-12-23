import { routingDevice, siteOf, type ProjectFile } from '../model';
import { checkDhcpSnooping, checkPortSecurity } from './config-protection';
import { checkAccessPorts } from './config-ports';
import {
  checkAccessLists,
  checkDeviations,
  checkDhcp,
  checkGatewayAddresses,
  checkNat,
  checkRemoteAccess,
} from './config-routing';
import { checkBundles, checkSpanningTree } from './config-redundancy';
import { checkNativeVlans, checkTrunks, checkVlansExist } from './config-switching';
import type { DeviceStates } from './context';
import type { Finding } from './findings';
import { checkAddressing } from './plan-addressing';
import { checkCables } from './plan-cables';
import { checkTopology } from './plan-topology';

export * from './findings';
export { activeChecks } from './active';
export { readDevice, type DeviceState, type DeviceStates } from './context';

/** Checks the plan itself: P01 to P09. */
export function checkPlan(project: ProjectFile): Finding[] {
  const site = siteOf(project);
  return [...checkAddressing(site), ...checkTopology(site), ...checkCables(site)];
}

/**
 * Compares configurations with the plan: C01 to C14 and deviations D01 to D05.
 * Works for generated configurations and for pasted output of real devices.
 */
export function checkConfigs(project: ProjectFile, states: DeviceStates): Finding[] {
  const site = siteOf(project);
  const findings = [...checkTrunks(site, states), ...checkNativeVlans(site, states), ...checkBundles(site, states)];
  for (const device of site.devices) {
    const state = states[device.id];
    if (!state) continue;
    const { config } = state;
    findings.push(...checkVlansExist(site, device, state));
    if (device.id === routingDevice(site)?.id) {
      findings.push(
        ...checkGatewayAddresses(site, device, config),
        ...checkDhcp(site, device, config),
        ...checkAccessLists(site, device, config),
      );
    }
    if (device.role === 'gateway') findings.push(...checkNat(site, device, config));
    findings.push(
      ...checkRemoteAccess(site, device, config),
      ...checkDeviations(site, device, config),
      ...checkAccessPorts(site, device, config),
      ...checkPortSecurity(site, device, config),
      ...checkDhcpSnooping(site, device, config),
      ...checkSpanningTree(site, device, config),
    );
  }
  return findings.sort((a, b) => a.code.localeCompare(b.code));
}
