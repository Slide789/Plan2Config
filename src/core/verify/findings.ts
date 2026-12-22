export type Severity = 'error' | 'warning' | 'hint';

/**
 * A finding contains no text, only keys. The UI looks up message, explanation
 * and suggested fix in the language files under checks.<code>.<variant>.
 */
export interface Finding {
  code: string;
  variant: string;
  severity: Severity;
  params: Record<string, string | number>;
  device?: string;
}

/** Every variant that exists. A test compares this list with the language files. */
export const FINDING_VARIANTS = {
  P01: ['overlap', 'outside', 'transit', 'notReadable'],
  P02: ['tooSmall', 'poolTooSmall'],
  P03: ['gateway', 'dhcpRange', 'dhcpOrder', 'gatewayInPool', 'wanGateway', 'transitAddress'],
  P04: ['duplicate', 'reserved', 'defaultVlan', 'infrastructure'],
  P05: ['notEnoughPorts', 'zoneShort'],
  P06: [
    'noRoutingDevice',
    'noInternetRouter',
    'multipleRouters',
    'noSwitch',
    'unconnected',
    'multipleRouterLinks',
    'coreNotAtRouter',
    'wrongLinkType',
  ],
  P07: ['unknownPort', 'usedTwice', 'noWanPort', 'needsModule'],
} as const;

export type FindingCode = keyof typeof FINDING_VARIANTS;

export function finding<Code extends FindingCode>(
  code: Code,
  variant: (typeof FINDING_VARIANTS)[Code][number],
  severity: Severity,
  params: Finding['params'] = {},
  device?: string,
): Finding {
  return { code, variant, severity, params, ...(device === undefined ? {} : { device }) };
}
