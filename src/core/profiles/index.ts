import { z } from 'zod';
import c2960 from './c2960-24tt.json';
import c3560 from './c3560-24ps.json';
import c3650 from './c3650-24ps.json';
import isr1941 from './isr-1941.json';
import isr2911 from './isr-2911.json';
import isr4321 from './isr-4321.json';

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
  }),
  /** Packet Tracer version in which the profile was tested, null = not tested yet. */
  verifiedIn: z.string().nullable(),
});

export type Profile = z.infer<typeof profileSchema>;

/** To support a new model, add its JSON file and list it here. */
export const PROFILES: readonly Profile[] = [isr1941, isr2911, isr4321, c2960, c3560, c3650].map((data) =>
  profileSchema.parse(data),
);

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
