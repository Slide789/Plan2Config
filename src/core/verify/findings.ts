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
  /** Site of a problem in the plan, only set if there are several sites. */
  site?: string;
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
  P08: ['limitTooLow'],
  P09: ['parallel', 'ring', 'bundleBroken', 'mixedSpeed'],
  P10: ['overlap', 'lineSubnet', 'noPort', 'sameAddress', 'notConnected', 'needsFixedAddress', 'vpnUnconfirmed'],
  C01: ['missing', 'notTrunk'],
  C02: ['missing', 'notCheckable'],
  C03: ['mismatch', 'notPlanned'],
  C04: ['missing', 'wrongAddress', 'shutdown'],
  C05: ['missing', 'wrongGateway'],
  C06: ['notExcluded'],
  C07: ['noRule', 'noOverload', 'missing'],
  C08: ['inside', 'outside'],
  C09: ['missing', 'direction', 'undefinedList', 'tooOpen', 'tooStrict', 'notCheckable'],
  C10: ['telnet', 'noAccessClass', 'accessClassOpen', 'accessClassBlocks', 'shouldBeOff', 'noVty'],
  C11: ['off', 'limit'],
  C12: ['off', 'vlans', 'trunk', 'openPort', 'option82'],
  C13: ['notBundled', 'modes', 'portChannel'],
  C14: ['mode', 'notRoot', 'wrongRoot', 'portfast', 'bpduGuard'],
  C15: ['missing', 'line', 'passive', 'notAdvertised', 'sameId'],
  C16: ['notApplied', 'peer', 'methods', 'traffic', 'nat'],
  // Deviations from the plan that a real device can have in addition.
  D01: ['hostname'],
  D02: ['wrongVlan', 'notAccess', 'shutdown', 'unusedOpen'],
  D03: ['address', 'shutdown'],
  D04: ['route', 'defaultGateway'],
  D05: ['ipRouting'],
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
