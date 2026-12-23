import { routingDevice, type ProjectFile, type Site } from '../model';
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
import { checkOspf, checkRouterIds } from './config-sites';
import { checkNativeVlans, checkTrunks, checkVlansExist } from './config-switching';
import { checkVpn } from './config-vpn';
import type { DeviceStates } from './context';
import type { Finding } from './findings';
import { checkAddressing } from './plan-addressing';
import { checkCables } from './plan-cables';
import { checkSites } from './plan-sites';
import { checkTopology } from './plan-topology';

export * from './findings';
export { activeChecks } from './active';
export { readDevice, type DeviceState, type DeviceStates } from './context';

/** Checks the plan itself: P01 to P10. */
export function checkPlan(project: ProjectFile): Finding[] {
  const several = project.sites.length > 1;
  const findings = project.sites.flatMap((site) =>
    [...checkAddressing(site), ...checkTopology(project, site), ...checkCables(site)].map((finding) =>
      several ? { ...finding, site: site.id } : finding,
    ),
  );
  return several ? [...findings, ...checkSites(project)] : findings;
}

/**
 * Compares configurations with the plan: C01 to C16 and deviations D01 to D05.
 * Works for generated configurations and for pasted output of real devices.
 */
export function checkConfigs(project: ProjectFile, states: DeviceStates): Finding[] {
  const findings = [...project.sites.flatMap((site) => checkSite(project, site, states)), ...checkRouterIds(project, states)];
  return findings.sort((a, b) => a.code.localeCompare(b.code));
}

function checkSite(project: ProjectFile, site: Site, states: DeviceStates): Finding[] {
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
        ...checkAccessLists(project, site, device, config),
      );
    }
    if (device.role === 'gateway') {
      findings.push(...checkNat(site, device, config), ...checkOspf(project, site, device, config), ...checkVpn(project, site, device, config));
    }
    findings.push(
      ...checkRemoteAccess(site, device, config),
      ...checkDeviations(site, device, config),
      ...checkAccessPorts(site, device, config),
      ...checkPortSecurity(site, device, config),
      ...checkDhcpSnooping(site, device, config),
      ...checkSpanningTree(site, device, config),
    );
  }
  return findings;
}
