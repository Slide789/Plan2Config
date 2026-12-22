import { siteOf, type Device, type ProjectFile } from '../model';
import { toText, type ConfigBlock } from './blocks';
import { routerBlocks } from './router';
import { switchBlocks } from './switch';

export * from './blocks';

export interface DeviceConfig {
  device: Device;
  blocks: ConfigBlock[];
  text: string;
}

/** Generates all configurations. The plan must not contain errors, see checkPlan(). */
export function generateConfigs(project: ProjectFile): DeviceConfig[] {
  const site = siteOf(project);
  const { domain } = project.project;
  return site.devices.map((device) => {
    const blocks =
      device.role === 'gateway' ? routerBlocks(site, device, domain) : switchBlocks(site, device, domain);
    return { device, blocks, text: toText(blocks) };
  });
}

/**
 * Steps that must be typed on the device. Passwords and keys never appear in a
 * generated configuration. <...> marks what has to be replaced.
 */
export const manualSteps = (remoteAccess: boolean): string[] => [
  'enable',
  'configure terminal',
  'enable secret <ENABLE-PASSWORD>',
  'username admin secret <ADMIN-PASSWORD>',
  ...(remoteAccess ? ['crypto key generate rsa', '2048', 'ip ssh version 2'] : []),
  'line console 0',
  'login local',
  'end',
  'copy running-config startup-config',
];
