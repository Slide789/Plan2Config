import { z } from 'zod';
import c2950 from './c2950-24.json';
import c2950t from './c2950t-24.json';
import c2960 from './c2960-24tt.json';
import c3560 from './c3560-24ps.json';
import c3650 from './c3650-24ps.json';
import c8200 from './c8200.json';
import c9200l from './c9200l-24t.json';
import ie2000 from './ie-2000.json';
import ie3400 from './ie-3400.json';
import isr1841 from './isr-1841.json';
import isr1941 from './isr-1941.json';
import isr2811 from './isr-2811.json';
import isr2901 from './isr-2901.json';
import isr2911 from './isr-2911.json';
import isr4321 from './isr-4321.json';
import isr4331 from './isr-4331.json';

const profileSchema = z.strictObject({
  id: z.string(),
  displayName: z.string(),
  kind: z.enum(['router', 'switch']),
  os: z.enum(['ios', 'ios-xe']),
  ports: z.array(
    z.strictObject({
      prefix: z.string(),
      from: z.number(),
      to: z.number(),
      use: z.enum(['access', 'uplink', 'routed']),
      /** The port is an empty slot until a transceiver module is installed. */
      requiresModule: z.boolean().optional(),
    }),
  ),
  features: z.strictObject({
    layer3: z.boolean(),
    needsIpRoutingCommand: z.boolean(),
    needsTrunkEncapsulation: z.boolean(),
    nat: z.boolean(),
    dhcpServer: z.boolean(),
    /** True if a source shows DHCP snooping working on this model in Packet Tracer, see docs/DEVICES.md. */
    dhcpSnoopingConfirmed: z.boolean().optional(),
    /** True if a source shows a site-to-site VPN working on this model in Packet Tracer, see docs/DEVICES.md. */
    vpnConfirmed: z.boolean().optional(),
    /** Name of the licence module that has to be activated before VPN commands work. */
    securityLicense: z.enum(['c1900', 'c2900']).optional(),
  }),
  /** False if the port names come from documentation or published labs, see docs/DEVICES.md. */
  portsConfirmed: z.boolean(),
  /** Packet Tracer version in which the profile was tested, null = not tested yet. */
  verifiedIn: z.string().nullable(),
});

export type Profile = z.infer<typeof profileSchema>;

/** To support a new model, add its JSON file and list it here. The user interface shows them in this order. */
export const PROFILES: readonly Profile[] = [
  isr1841,
  isr2811,
  isr1941,
  isr2901,
  isr2911,
  isr4321,
  isr4331,
  c8200,
  c2950,
  c2950t,
  c2960,
  ie2000,
  c3560,
  c3650,
  c9200l,
  ie3400,
].map((data) => profileSchema.parse(data));

export const findProfile = (id: string): Profile | undefined => PROFILES.find((profile) => profile.id === id);

export function profileOf(device: { profile: string }): Profile {
  const profile = findProfile(device.profile);
  if (!profile) throw new Error(`Unknown device profile: ${device.profile}`);
  return profile;
}

export interface Port {
  name: string;
  prefix: string;
  number: number;
  use: Profile['ports'][number]['use'];
  requiresModule: boolean;
}

export const portsOf = (profile: Profile): Port[] =>
  profile.ports.flatMap(({ prefix, from, to, use, requiresModule = false }) =>
    Array.from({ length: to - from + 1 }, (_, index) => ({
      name: `${prefix}${from + index}`,
      prefix,
      number: from + index,
      use,
      requiresModule,
    })),
  );
