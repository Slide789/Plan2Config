import { firstHost, lastHost, parseSubnet, sizeOf } from '../ip';
import type { Device, Site, Zone } from '../model';
import { parseConfig, parseVlanBrief, type ParsedConfig, type ParsedInterface } from '../parse';

/** What is known about one device. */
export interface DeviceState {
  config: ParsedConfig;
  /** Undefined if the VLANs of the device are unknown. */
  vlans?: Record<number, string>;
}

/** Key: device id. Devices without a configuration are missing and get skipped. */
export type DeviceStates = Record<string, DeviceState>;

export function readDevice(runningConfig: string, vlanBrief = ''): DeviceState {
  const config = parseConfig(runningConfig);
  const table = parseVlanBrief(vlanBrief);
  // In VTP server mode the running configuration does not list the VLANs.
  return config.vlansKnown || table ? { config, vlans: { ...config.vlans, ...table } } : { config };
}

/** First, middle and last host address stand for the whole zone. */
export function sampleHosts(zone: Zone): number[] {
  const subnet = parseSubnet(zone.subnet);
  return [...new Set([firstHost(subnet), subnet.network + sizeOf(subnet.prefix) / 2, lastHost(subnet)])];
}

/** The interface that is the gateway of a zone, on a router a subinterface, on a switch an SVI. */
export function gatewayInterface(device: Device, config: ParsedConfig, zone: Zone): ParsedInterface | undefined {
  if (device.role === 'core') return config.interfaces[`Vlan${zone.vlan}`];
  return Object.values(config.interfaces).find(({ encapsulation }) => encapsulation?.vlan === zone.vlan);
}

export const managementZones = (site: Site): Zone[] => site.zones.filter((zone) => zone.role === 'management');
