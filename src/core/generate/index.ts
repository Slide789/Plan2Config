import { type Device, type ProjectFile, type VpnPeer } from '../model';
import type { Profile } from '../profiles';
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
  return project.sites.flatMap((site) =>
    site.devices.map((device) => {
      const blocks = device.role === 'gateway' ? routerBlocks(project, site, device) : switchBlocks(project, site, device);
      return { device, blocks, text: toText(blocks) };
    }),
  );
}

/**
 * Steps that must be typed on the device. Passwords and keys never appear in a
 * generated configuration. <...> marks what has to be replaced.
 */
export const manualSteps = (remoteAccess: boolean, vpnPeers: VpnPeer[] = []): string[] => [
  'enable',
  'configure terminal',
  'enable secret <ENABLE-PASSWORD>',
  'username admin secret <ADMIN-PASSWORD>',
  ...(remoteAccess ? ['crypto key generate rsa', '2048', 'ip ssh version 2'] : []),
  ...vpnPeers.map(({ address }) => `crypto isakmp key <VPN-KEY> address ${address}`),
  'line console 0',
  'login local',
  'end',
  'copy running-config startup-config',
];

/** Some routers accept VPN commands only after this licence is active, which needs a restart. */
export const licenseSteps = ({ features }: Profile): string[] =>
  features.securityLicense
    ? [
        'enable',
        'configure terminal',
        `license boot module ${features.securityLicense} technology-package securityk9`,
        'end',
        'copy running-config startup-config',
        'reload',
      ]
    : [];
