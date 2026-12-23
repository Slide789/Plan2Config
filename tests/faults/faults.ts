import type { NetworkName } from '../fixtures/networks';

export interface Fault {
  /** Expected finding, for example "C01 missing". */
  expected: string;
  network: NetworkName;
  /** Device whose reference configuration gets the fault. */
  device: string;
  find: string | RegExp;
  replace: string;
}

/** Each fault is one edit of a correct reference configuration from tests/golden. */
export const FAULTS: Fault[] = [
  { expected: 'C01 missing', network: 'small', device: 'sw1', find: 'allowed vlan 10,20,30,99', replace: 'allowed vlan 10,20,99' },
  { expected: 'C01 missing', network: 'medium', device: 'sw3', find: 'allowed vlan 10,20,30,40,99', replace: 'allowed vlan 10,20,30,40' },
  { expected: 'C01 notTrunk', network: 'small', device: 'sw1', find: ' switchport mode trunk\n', replace: '' },
  { expected: 'C02 missing', network: 'small', device: 'sw1', find: 'vlan 30\n name GUEST\n', replace: '' },
  { expected: 'C02 missing', network: 'small', device: 'sw1', find: 'vlan 998\n name PARKING\n', replace: '' },
  { expected: 'C03 mismatch', network: 'small', device: 'sw1', find: 'native vlan 999', replace: 'native vlan 998' },
  { expected: 'C03 mismatch', network: 'small', device: 'rt1', find: 'dot1Q 999 native', replace: 'dot1Q 999' },
  { expected: 'C04 wrongAddress', network: 'small', device: 'rt1', find: 'ip address 10.10.30.1 255.255.255.0', replace: 'ip address 10.10.30.2 255.255.255.0' },
  { expected: 'C04 wrongAddress', network: 'small', device: 'rt1', find: 'ip address 10.10.30.1 255.255.255.0', replace: 'ip address 10.10.30.1 255.255.0.0' },
  { expected: 'C04 missing', network: 'large', device: 'sw1', find: / ip address 10.10.2.1 .*\n/, replace: '' },
  { expected: 'C04 shutdown', network: 'large', device: 'sw1', find: /(access-group OFFICE-IN in\n) no shutdown/, replace: '$1 shutdown' },
  { expected: 'C05 wrongGateway', network: 'small', device: 'rt1', find: 'default-router 10.10.30.1', replace: 'default-router 10.10.30.2' },
  { expected: 'C05 missing', network: 'small', device: 'rt1', find: ' network 10.10.30.0 255.255.255.0', replace: ' network 10.10.31.0 255.255.255.0' },
  { expected: 'C06 notExcluded', network: 'small', device: 'rt1', find: 'excluded-address 10.10.30.1 10.10.30.50\n', replace: 'excluded-address 10.10.30.1 10.10.30.40\n' },
  { expected: 'C07 missing', network: 'small', device: 'rt1', find: /(NAT-INSIDE\n.*\n.*\n) permit 10.10.30.0 0.0.0.255\n/, replace: '$1' },
  { expected: 'C07 missing', network: 'large', device: 'rt1', find: 'permit 10.10.0.0 0.0.1.255', replace: 'permit 10.10.0.0 0.0.0.255' },
  { expected: 'C07 noRule', network: 'small', device: 'rt1', find: /ip nat inside source.*\n/, replace: '' },
  { expected: 'C07 noOverload', network: 'small', device: 'rt1', find: ' overload', replace: '' },
  { expected: 'C08 inside', network: 'small', device: 'rt1', find: ' ip nat inside\n', replace: '' },
  { expected: 'C08 inside', network: 'large', device: 'rt1', find: ' ip nat inside\n', replace: '' },
  { expected: 'C08 outside', network: 'small', device: 'rt1', find: ' ip nat outside\n', replace: '' },
  { expected: 'C09 missing', network: 'small', device: 'rt1', find: ' ip access-group GUEST-IN in\n', replace: '' },
  { expected: 'C09 direction', network: 'small', device: 'rt1', find: 'GUEST-IN in', replace: 'GUEST-IN out' },
  { expected: 'C09 undefinedList', network: 'small', device: 'rt1', find: 'access-group GUEST-IN', replace: 'access-group GEST-IN' },
  { expected: 'C09 tooOpen', network: 'small', device: 'rt1', find: ' deny ip 10.10.30.0 0.0.0.255 10.10.0.0 0.0.255.255\n', replace: '' },
  { expected: 'C09 tooOpen', network: 'small', device: 'rt1', find: / (permit tcp 10.10.10.0 0.0.0.255 10.10.99.0 0.0.0.255) established/, replace: ' $1' },
  { expected: 'C09 tooStrict', network: 'small', device: 'rt1', find: ' permit icmp 10.10.10.0 0.0.0.255 10.10.99.0 0.0.0.255 echo-reply\n', replace: '' },
  { expected: 'C09 tooStrict', network: 'small', device: 'rt1', find: ' permit udp any eq 68 any eq 67\n', replace: '' },
  { expected: 'C09 tooStrict', network: 'large', device: 'sw1', find: /( permit ip 10.10.2.0 0.0.0.255 10.10.3.0 0.0.0.31\n)((?:.*\n){2})( deny .*\n)/, replace: '$2$3$1' },
  { expected: 'C09 notCheckable', network: 'small', device: 'rt1', find: /(permit ip 10.10.30.0 0.0.0.255 any)/, replace: '$1 time-range NIGHT' },
  { expected: 'C10 telnet', network: 'small', device: 'sw1', find: 'transport input ssh', replace: 'transport input telnet ssh' },
  { expected: 'C10 telnet', network: 'small', device: 'sw1', find: ' transport input ssh\n', replace: '' },
  { expected: 'C10 noAccessClass', network: 'small', device: 'rt1', find: ' access-class SSH-ACCESS in\n', replace: '' },
  { expected: 'C10 accessClassOpen', network: 'small', device: 'rt1', find: /(SSH-ACCESS\n) permit .*/, replace: '$1 permit any' },
  { expected: 'C10 accessClassBlocks', network: 'small', device: 'rt1', find: /(SSH-ACCESS\n) permit .*/, replace: '$1 permit host 10.10.99.5' },
  { expected: 'D01 hostname', network: 'small', device: 'sw1', find: 'hostname SW-HQ-01', replace: 'hostname Switch' },
  { expected: 'D02 wrongVlan', network: 'small', device: 'sw1', find: 'access vlan 20', replace: 'access vlan 30' },
  { expected: 'D02 notAccess', network: 'small', device: 'sw1', find: /(description TECH\n switchport mode) access/, replace: '$1 trunk' },
  { expected: 'D02 shutdown', network: 'small', device: 'sw1', find: /(access vlan 20\n) no shutdown/, replace: '$1 shutdown' },
  { expected: 'D02 unusedOpen', network: 'small', device: 'sw1', find: /\n shutdown/, replace: '' },
  { expected: 'D03 address', network: 'small', device: 'rt1', find: '203.0.113.2 255', replace: '203.0.113.3 255' },
  { expected: 'D03 address', network: 'large', device: 'sw1', find: '10.10.255.254 255', replace: '10.10.255.250 255' },
  { expected: 'D03 address', network: 'large', device: 'rt1', find: 'ip address dhcp', replace: 'no ip address' },
  { expected: 'D03 shutdown', network: 'small', device: 'sw1', find: /(10.10.99.11 .*\n) no shutdown/, replace: '$1 shutdown' },
  { expected: 'D04 route', network: 'small', device: 'rt1', find: /ip route .*\n/, replace: '' },
  { expected: 'D04 route', network: 'large', device: 'rt1', find: /ip route 10.10.0.0 .*\n/, replace: '' },
  { expected: 'D04 defaultGateway', network: 'small', device: 'sw1', find: /ip default-gateway .*\n/, replace: '' },
  { expected: 'D05 ipRouting', network: 'large', device: 'sw1', find: 'ip routing\n', replace: '' },
  { expected: 'C11 off', network: 'protected', device: 'sw1', find: ' switchport port-security\n', replace: '' },
  { expected: 'C11 limit', network: 'protected', device: 'sw1', find: 'port-security maximum 2', replace: 'port-security maximum 20' },
  { expected: 'C11 limit', network: 'protected', device: 'sw1', find: / switchport port-security maximum 39\n/, replace: '' },
  { expected: 'C12 off', network: 'protected', device: 'sw2', find: 'ip dhcp snooping\n', replace: '' },
  { expected: 'C12 vlans', network: 'protected', device: 'sw1', find: 'snooping vlan 10,20,99', replace: 'snooping vlan 10,99' },
  { expected: 'C12 trunk', network: 'protected', device: 'sw1', find: ' ip dhcp snooping trust\n', replace: '' },
  { expected: 'C12 openPort', network: 'protected', device: 'sw1', find: ' switchport port-security\n', replace: ' switchport port-security\n ip dhcp snooping trust\n' },
  { expected: 'C12 option82', network: 'protected', device: 'sw1', find: 'no ip dhcp snooping information option\n', replace: '' },
  { expected: 'C13 notBundled', network: 'redundant', device: 'sw1', find: ' channel-group 1 mode active\n', replace: '' },
  { expected: 'C13 modes', network: 'redundant', device: 'sw1', find: /channel-group 1 mode active/g, replace: 'channel-group 1 mode on' },
  { expected: 'C13 portChannel', network: 'redundant', device: 'sw1', find: /(interface Port-channel1\n(?: .*\n)*? switchport trunk allowed vlan) 10,20,99/, replace: '$1 10,20' },
  { expected: 'C14 mode', network: 'redundant', device: 'sw1', find: 'spanning-tree mode rapid-pvst\n', replace: '' },
  { expected: 'C14 notRoot', network: 'redundant', device: 'sw1', find: / priority 24576/, replace: ' priority 32768' },
  { expected: 'C14 wrongRoot', network: 'redundant', device: 'sw2', find: / priority 28672/, replace: ' priority 4096' },
  { expected: 'C14 portfast', network: 'redundant', device: 'sw2', find: ' spanning-tree portfast\n', replace: '' },
  { expected: 'C14 bpduGuard', network: 'redundant', device: 'sw2', find: ' spanning-tree bpduguard enable\n', replace: '' },
];
