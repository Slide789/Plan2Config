import { describe, expect, test } from 'vitest';
import { canonicalInterface, parseConfig, parseVlanBrief } from '../../src/core/parse';
import { readFixture } from '../fixtures';

test('interface names are normalised', () => {
  expect(['gi0/1', 'Gig 0/1', 'GigabitEthernet0/1'].map(canonicalInterface)).toEqual(
    Array(3).fill('GigabitEthernet0/1'),
  );
  expect(canonicalInterface('vlan 99')).toBe('Vlan99');
  expect(canonicalInterface('fa0/1.30')).toBe('FastEthernet0/1.30');
});

describe('generated configurations', () => {
  const router = parseConfig(readFixture('../golden/small/RT-HQ-01.cfg'));
  const accessSwitch = parseConfig(readFixture('../golden/small/SW-HQ-01.cfg'));

  test('router', () => {
    expect(router.hostname).toBe('RT-HQ-01');
    expect(router.interfaces['GigabitEthernet0/1.30']).toEqual({
      name: 'GigabitEthernet0/1.30',
      shutdown: false,
      switchport: true,
      address: { ip: '10.10.30.1', mask: '255.255.255.0' },
      nat: 'inside',
      accessGroups: [{ list: 'GUEST-IN', direction: 'in' }],
      encapsulation: { vlan: 30, native: false },
    });
    expect(router.dhcpPools.map(({ name }) => name)).toEqual(['OFFICE', 'TECH', 'GUEST']);
    expect(router.natRules).toEqual([{ accessList: 'NAT-INSIDE', outside: 'GigabitEthernet0/0', overload: true }]);
    expect(router.routes).toEqual([{ network: '0.0.0.0', mask: '0.0.0.0', target: '203.0.113.1' }]);
    expect(router.vtyLines).toEqual([{ from: 0, to: 15, accessClassIn: 'SSH-ACCESS', transportInput: ['ssh'] }]);
    const entries = Object.values(router.accessLists).flat();
    expect(entries.filter((entry) => entry.unsupported)).toEqual([]);
  });

  test('switch', () => {
    expect(accessSwitch.vlans).toMatchObject({ 10: 'OFFICE', 998: 'PARKING', 999: 'NATIVE' });
    expect(accessSwitch.interfaces['FastEthernet0/8']).toMatchObject({ mode: 'access', accessVlan: 10 });
    expect(accessSwitch.interfaces['FastEthernet0/24']).toMatchObject({ accessVlan: 998, shutdown: true });
    expect(accessSwitch.interfaces['GigabitEthernet0/1']).toMatchObject({
      mode: 'trunk',
      nativeVlan: 999,
      allowedVlans: [10, 20, 30, 99],
    });
    expect(accessSwitch.defaultGateway).toBe('10.10.99.1');
  });
});

describe('output of a device', () => {
  test('prompts, page breaks and Windows line endings do not matter', () => {
    const config = parseConfig(
      [
        'SW1#show running-config',
        'Building configuration...',
        '',
        'Current configuration : 1234 bytes',
        '!',
        'interface FastEthernet0/1',
        ' switchport access vlan 10',
        ' --More-- \b\b\b\b\b\b\b\b\b        \b\b\b\b\b\b\b\b\b switchport mode access',
        '!',
        'SW1#',
      ].join('\r\n'),
    );
    expect(config.interfaces).toEqual({
      'FastEthernet0/1': {
        name: 'FastEthernet0/1',
        shutdown: false,
        switchport: true,
        accessGroups: [],
        mode: 'access',
        accessVlan: 10,
      },
    });
    expect(config.vlansKnown).toBe(false);
  });

  test('named ports, sequence numbers and numbered lists', () => {
    const { accessLists } = parseConfig(
      [
        'ip access-list extended A',
        ' 10 permit udp any eq bootpc any eq bootps',
        ' 20 permit tcp 10.0.0.0 0.0.0.255 host 10.0.1.1 eq 22 (3 matches)',
        ' 30 permit tcp any any established',
        ' remark some text',
        'access-list 1 permit 10.0.0.0 0.0.0.255',
        'access-list 101 permit icmp any any echo-reply',
      ].join('\n'),
    );
    expect(accessLists['A']).toHaveLength(3);
    expect(accessLists['A']![0]).toMatchObject({ sourcePort: { ports: [68] }, destinationPort: { ports: [67] } });
    expect(accessLists['A']![1]).toMatchObject({ destinationPort: { operator: 'eq', ports: [22] } });
    expect(accessLists['A']![2]).toMatchObject({ established: true });
    expect(accessLists['1']).toMatchObject([{ protocol: 'ip', source: { ip: '10.0.0.0' } }]);
    expect(accessLists['101']).toMatchObject([{ icmpType: 'echo-reply' }]);
  });

  test('unknown details of an access list are marked, not ignored', () => {
    const { accessLists } = parseConfig('ip access-list extended A\n permit tcp any any time-range NIGHT');
    expect(accessLists['A']![0]!.unsupported).toBe('permit tcp any any time-range NIGHT');
  });

  test('VLAN lists on trunks', () => {
    const allowed = (...lines: string[]) =>
      parseConfig(
        ['interface Gi0/1', ...lines.map((line) => ` switchport trunk allowed vlan ${line}`)].join('\n'),
      ).interfaces['GigabitEthernet0/1']!.allowedVlans;
    expect(allowed('10,20-22')).toEqual([10, 20, 21, 22]);
    expect(allowed('10', 'add 30')).toEqual([10, 30]);
    expect(allowed('all')).toBeUndefined();
    expect(allowed('none')).toEqual([]);
    expect(allowed('except 10')).toHaveLength(4093);
  });

  test('a routed port and split VTY lines', () => {
    const config = parseConfig(
      'interface GigabitEthernet1/0/24\n no switchport\n ip address 10.0.0.2 255.255.255.252\n!\n' +
        'line vty 0 4\n access-class 1 in\n transport input ssh\nline vty 5 15\n login\n',
    );
    expect(config.interfaces['GigabitEthernet1/0/24']!.switchport).toBe(false);
    expect(config.vtyLines).toEqual([
      { from: 0, to: 4, accessClassIn: '1', transportInput: ['ssh'] },
      { from: 5, to: 15 },
    ]);
  });
});

test('show vlan brief', () => {
  const vlans = parseVlanBrief(`
VLAN Name                             Status    Ports
---- -------------------------------- --------- -------------------------------
1    default                          active
10   OFFICE                           active    Fa0/1, Fa0/2, Fa0/3, Fa0/4
                                                Fa0/5, Fa0/6, Fa0/7, Fa0/8
1002 fddi-default                     act/unsup
`);
  expect(vlans).toEqual({ 1: 'default', 10: 'OFFICE', 1002: 'fddi-default' });
  expect(parseVlanBrief('% Invalid input')).toBeUndefined();
});

test('reads a VPN from a running configuration, which shortens commands and leaves out defaults', () => {
  const config = parseConfig(
    ['crypto isakmp policy 10', ' encr aes', ' authentication pre-share', ' group 5', '!', 'crypto map VPN-MAP 10 ipsec-isakmp ', ' set peer 203.0.113.6', ' set transform-set VPN-SET ', ' match address VPN-BR1', '!', 'interface GigabitEthernet0/0', ' crypto map VPN-MAP'].join('\n'),
  );
  expect(config.isakmpPolicies).toEqual([{ encryption: 'aes', hash: 'sha', authentication: 'pre-share', group: '5' }]);
  expect(config.cryptoMaps).toEqual([{ name: 'VPN-MAP', peers: ['203.0.113.6'], transformSet: 'VPN-SET', accessList: 'VPN-BR1' }]);
  expect(config.interfaces['GigabitEthernet0/0']?.cryptoMap).toBe('VPN-MAP');
});
