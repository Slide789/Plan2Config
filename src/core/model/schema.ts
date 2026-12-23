import { z } from 'zod';
import { isIp, isPrivate, parseInterfaceAddress, parseSubnet } from '../ip';
import { findProfile } from '../profiles';

export const SCHEMA_VERSION = 1;

function succeeds(action: () => unknown): boolean {
  try {
    action();
    return true;
  } catch {
    return false;
  }
}

// Field schemas are exported because the UI validates single inputs with them.
export const ipSchema = z.string().refine(isIp, 'invalidIp');

export const subnetSchema = z
  .string()
  .refine((text) => succeeds(() => parseSubnet(text)) && parseSubnet(text).prefix <= 30, 'invalidSubnet');

export const supernetSchema = subnetSchema.refine(
  (text) => succeeds(() => parseSubnet(text)) && isPrivate(parseSubnet(text)),
  'notPrivate',
);

export const interfaceAddressSchema = z
  .string()
  .refine(
    (text) => succeeds(() => parseInterfaceAddress(text)) && parseInterfaceAddress(text).subnet.prefix <= 30,
    'invalidInterfaceAddress',
  );

/** Names that end up in configurations: ASCII only, no spaces. */
export const zoneNameSchema = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9_-]{0,31}$/, 'invalidName')
  .refine((name) => !['DEFAULT', 'NATIVE', 'PARKING'].includes(name.toUpperCase()), 'reservedName');

export const hostnameSchema = z.string().regex(/^[A-Za-z]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/, 'invalidHostname');

export const domainSchema = z
  .string()
  .max(200, 'invalidDomain')
  .regex(/^([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/, 'invalidDomain');

export const projectNameSchema = z.string().trim().min(1, 'required').max(80, 'tooLong');

export const vlanSchema = z.number().int().min(1, 'invalidVlan').max(4094, 'invalidVlan');

const count = (max: number) => z.number().int().min(0, 'invalidNumber').max(max, 'invalidNumber');
export const hostsSchema = count(65000).min(1, 'invalidNumber');
export const reserveSchema = count(500);
export const wiredPortsSchema = count(500);
/** 132 is the limit of the Catalyst 2950, newer models allow more. */
export const portLimitSchema = count(132).min(1, 'invalidNumber');

const idSchema = z.string().regex(/^[a-z][a-z0-9-]*$/, 'invalidId');
const portNameSchema = z.string().regex(/^[A-Za-z]+\d+(\/\d+)*$/, 'invalidPort');

const zoneSchema = z.strictObject({
  id: idSchema,
  name: zoneNameSchema,
  role: z.enum(['user', 'guest', 'server', 'management']),
  vlan: vlanSchema,
  hosts: hostsSchema,
  reservePercent: reserveSchema,
  wiredPorts: wiredPortsSchema,
  /** Port security: devices allowed on one port. Without it, the value from portLimit() is used. */
  portLimit: portLimitSchema.optional(),
  subnet: subnetSchema,
  gateway: ipSchema,
  dhcp: z.discriminatedUnion('enabled', [
    z.strictObject({
      enabled: z.literal(true),
      start: ipSchema,
      end: ipSchema,
      dns: z.array(ipSchema).min(1, 'required').max(8, 'invalidNumber'),
    }),
    z.strictObject({ enabled: z.literal(false) }),
  ]),
  internet: z.boolean(),
});

const portRefSchema = z.strictObject({ device: idSchema, port: portNameSchema });

const wanSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('static'),
    address: interfaceAddressSchema,
    gateway: ipSchema,
    /** Router port to the provider. Without it, the first port that has no link is used. */
    port: portNameSchema.optional(),
  }),
  z.strictObject({ type: z.literal('dhcp'), port: portNameSchema.optional() }),
]);

const deviceSchema = z.strictObject({
  id: idSchema,
  profile: z.string().min(1),
  hostname: hostnameSchema,
  /** gateway = router, core = layer 3 switch that routes between VLANs, access = layer 2 switch */
  role: z.enum(['gateway', 'core', 'access']),
  managementIp: ipSchema.optional(),
  /** Place in the network diagram. Without it, the diagram arranges the device itself. */
  position: z.strictObject({ x: z.number(), y: z.number() }).optional(),
});

const linkSchema = z.strictObject({
  /** trunk = carries all VLANs, routed = transit network between router and layer 3 switch */
  type: z.enum(['trunk', 'routed']),
  a: portRefSchema,
  b: portRefSchema,
  /** Links with the same number form one EtherChannel. The number only has a meaning in the project file. */
  bundle: z.number().int().min(1).max(999).optional(),
});

const portAssignmentSchema = z.strictObject({
  device: idSchema,
  prefix: z.string().regex(/^[A-Za-z]+(\d+\/)*$/, 'invalidPort'),
  from: z.number().int().min(0),
  to: z.number().int().max(999),
  zone: idSchema,
});

function duplicates(values: string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) !== index);
}

const siteSchema = z
  .strictObject({
    id: idSchema,
    name: z.string().min(1),
    addressing: z.strictObject({ supernet: supernetSchema, mode: z.enum(['readable', 'compact']) }),
    vlans: z
      .strictObject({ native: vlanSchema, parking: vlanSchema })
      .default({ native: 999, parking: 998 }),
    /** Remote access to the devices. Older project files do not have this field, there it was always on. */
    ssh: z.boolean().default(true),
    /** Port security on all ports of the zones. */
    portSecurity: z.boolean().optional(),
    dhcpSnooping: z.boolean().optional(),
    /** Suggests two bundled cables between switches instead of one. */
    doubleLinks: z.boolean().optional(),
    spanningTree: z.boolean().optional(),
    wan: wanSchema,
    /** Only needed when a layer 3 switch routes between the VLANs. */
    transit: z
      .strictObject({ subnet: subnetSchema, routerAddress: ipSchema, switchAddress: ipSchema })
      .optional(),
    zones: z.array(zoneSchema),
    access: z.array(z.strictObject({ from: idSchema, to: idSchema, mode: z.enum(['both', 'oneWay']) })),
    devices: z.array(deviceSchema),
    links: z.array(linkSchema),
    portAssignments: z.array(portAssignmentSchema),
  })
  .superRefine((site, context) => {
    const report = (message: string, path: (string | number)[]) =>
      context.addIssue({ code: 'custom', message, path });

    for (const id of duplicates(site.zones.map((zone) => zone.id))) report(`duplicate zone id "${id}"`, ['zones']);
    for (const name of duplicates(site.zones.map((zone) => zone.name.toUpperCase()))) {
      report(`duplicate zone name "${name}"`, ['zones']);
    }
    for (const id of duplicates(site.devices.map((device) => device.id))) {
      report(`duplicate device id "${id}"`, ['devices']);
    }
    for (const name of duplicates(site.devices.map((device) => device.hostname.toUpperCase()))) {
      report(`duplicate hostname "${name}"`, ['devices']);
    }

    site.devices.forEach((device, index) => {
      const profile = findProfile(device.profile);
      if (!profile) return report(`unknown device model "${device.profile}"`, ['devices', index]);
      const fits = {
        gateway: profile.kind === 'router',
        core: profile.kind === 'switch' && profile.features.layer3,
        access: profile.kind === 'switch',
      }[device.role];
      if (!fits) report(`${profile.displayName} cannot have the role "${device.role}"`, ['devices', index]);
    });

    const zoneIds = new Set(site.zones.map((zone) => zone.id));
    const deviceIds = new Set(site.devices.map((device) => device.id));
    site.access.forEach((rule, index) => {
      if (!zoneIds.has(rule.from) || !zoneIds.has(rule.to)) report('unknown zone', ['access', index]);
      if (rule.from === rule.to) report('a zone cannot have a rule for itself', ['access', index]);
    });
    for (const pair of duplicates(site.access.map((rule) => [rule.from, rule.to].sort().join(' and ')))) {
      report(`more than one rule for ${pair}`, ['access']);
    }
    site.links.forEach((link, index) => {
      if (!deviceIds.has(link.a.device) || !deviceIds.has(link.b.device)) report('unknown device', ['links', index]);
      if (link.a.device === link.b.device) report('a link needs two devices', ['links', index]);
    });
    site.portAssignments.forEach((assignment, index) => {
      if (!deviceIds.has(assignment.device)) report('unknown device', ['portAssignments', index]);
      if (!zoneIds.has(assignment.zone)) report('unknown zone', ['portAssignments', index]);
      if (assignment.from > assignment.to) report('"from" is greater than "to"', ['portAssignments', index]);
    });
  });

export const MAX_SITES = 4;
export const siteNameSchema = z.string().trim().min(1, 'required').max(80, 'tooLong');

const siteEndSchema = z.strictObject({
  site: idSchema,
  /** Router port. Without it, the first free port is used. */
  port: portNameSchema.optional(),
});

/** line = direct cable or leased line between the routers of two sites */
const lineSchema = z.strictObject({
  type: z.literal('line'),
  subnet: subnetSchema,
  a: siteEndSchema,
  b: siteEndSchema,
});

/** vpn = encrypted tunnel through the internet, between the WAN ports of two sites */
const vpnSchema = z.strictObject({
  type: z.literal('vpn'),
  a: z.strictObject({ site: idSchema }),
  b: z.strictObject({ site: idSchema }),
});

const siteLinkSchema = z.discriminatedUnion('type', [lineSchema, vpnSchema]);

const siteZoneSchema = z.strictObject({ site: idSchema, zone: idSchema });

export const projectFileSchema = z
  .strictObject({
    schemaVersion: z.literal(SCHEMA_VERSION),
    project: z.strictObject({ name: projectNameSchema, domain: domainSchema }),
    sites: z.array(siteSchema).min(1, 'a project needs a site').max(MAX_SITES, `at most ${MAX_SITES} sites`),
    siteLinks: z.array(siteLinkSchema),
    /** Like access of a site, but between zones of different sites. */
    siteAccess: z
      .array(z.strictObject({ from: siteZoneSchema, to: siteZoneSchema, mode: z.enum(['both', 'oneWay']) }))
      .optional(),
  })
  .superRefine((project, context) => {
    const report = (message: string, path: (string | number)[]) =>
      context.addIssue({ code: 'custom', message, path });
    const devices = project.sites.flatMap((site) => site.devices);

    for (const id of duplicates(project.sites.map((site) => site.id))) report(`duplicate site id "${id}"`, ['sites']);
    // Duplicates inside one site are reported there.
    if (project.sites.length > 1) {
      for (const id of duplicates(devices.map((device) => device.id))) report(`duplicate device id "${id}"`, ['sites']);
      for (const name of duplicates(devices.map((device) => device.hostname.toUpperCase()))) {
        report(`duplicate hostname "${name}"`, ['sites']);
      }
    }

    const siteIds = new Set(project.sites.map((site) => site.id));
    project.siteLinks.forEach(({ a, b }, index) => {
      if (!siteIds.has(a.site) || !siteIds.has(b.site)) report('unknown site', ['siteLinks', index]);
      if (a.site === b.site) report('a link needs two sites', ['siteLinks', index]);
    });
    for (const pair of duplicates(project.siteLinks.map(({ a, b }) => [a.site, b.site].sort().join(' and ')))) {
      report(`more than one link between ${pair}`, ['siteLinks']);
    }

    const access = project.siteAccess ?? [];
    const exists = (ref: { site: string; zone: string }) =>
      project.sites.some((site) => site.id === ref.site && site.zones.some((zone) => zone.id === ref.zone));
    access.forEach(({ from, to }, index) => {
      if (!exists(from) || !exists(to)) report('unknown zone', ['siteAccess', index]);
      if (from.site === to.site) report('rules inside a site belong to the site', ['siteAccess', index]);
    });
    const pairs = access.map(({ from, to }) => [from, to].map(({ site, zone }) => `${site}/${zone}`).sort().join(' and '));
    for (const pair of duplicates(pairs)) report(`more than one rule for ${pair}`, ['siteAccess']);
  });

export type ProjectFile = z.infer<typeof projectFileSchema>;
export type SiteLink = ProjectFile['siteLinks'][number];
export type SiteLine = Extract<SiteLink, { type: 'line' }>;
export type SiteAccessRule = NonNullable<ProjectFile['siteAccess']>[number];
export type SiteZoneRef = SiteAccessRule['from'];
export type Site = ProjectFile['sites'][number];
export type Zone = Site['zones'][number];
export type ZoneRole = Zone['role'];
export type Device = Site['devices'][number];
export type Link = Site['links'][number];
export type PortRef = Link['a'];
export type PortAssignment = Site['portAssignments'][number];
export type AccessRule = Site['access'][number];
