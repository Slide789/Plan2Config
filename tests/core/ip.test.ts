import { describe, expect, test } from 'vitest';
import {
  contains,
  findFreeSubnet,
  formatIp,
  formatSubnet,
  hostCount,
  isIp,
  isPrivate,
  lastHost,
  netmask,
  overlaps,
  parseInterfaceAddress,
  parseIp,
  parseSubnet,
  prefixForHosts,
  prefixFromNetmask,
  wildcard,
} from '../../src/core/ip';

const net = parseSubnet;

describe('addresses', () => {
  test.each(['0.0.0.0', '10.10.30.1', '192.168.255.254', '255.255.255.255'])('%s survives a round trip', (ip) => {
    expect(formatIp(parseIp(ip))).toBe(ip);
  });

  test.each(['10.0.0', '10.0.0.256', '10.0.0.01', '10.0.0.1.1', 'a.b.c.d', '', '10.0.0.-1'])(
    'rejects %j',
    (text) => expect(isIp(text)).toBe(false),
  );
});

describe('subnets', () => {
  test('netmask and wildcard', () => {
    expect(netmask(24)).toBe('255.255.255.0');
    expect(netmask(30)).toBe('255.255.255.252');
    expect(netmask(0)).toBe('0.0.0.0');
    expect(wildcard(16)).toBe('0.0.255.255');
    expect(prefixFromNetmask('255.255.254.0')).toBe(23);
    expect(prefixFromNetmask('255.0.255.0')).toBeUndefined();
  });

  test('a subnet must start at its network address, an interface address need not', () => {
    expect(() => parseSubnet('10.10.10.5/24')).toThrow();
    expect(formatSubnet(parseInterfaceAddress('203.0.113.2/30').subnet)).toBe('203.0.113.0/30');
    expect(() => parseSubnet('10.0.0.0/33')).toThrow();
  });

  test('works above 128.0.0.0, where signed 32-bit numbers would be negative', () => {
    expect(formatIp(lastHost(net('192.168.1.0/24')))).toBe('192.168.1.254');
  });

  test('overlaps and contains', () => {
    expect(overlaps(net('10.0.0.0/24'), net('10.0.0.128/25'))).toBe(true);
    expect(overlaps(net('10.0.0.0/24'), net('10.0.1.0/24'))).toBe(false);
    expect(contains(net('10.0.0.0/16'), net('10.0.255.0/24'))).toBe(true);
    expect(contains(net('10.0.0.0/24'), net('10.0.0.0/16'))).toBe(false);
  });

  test('prefixForHosts picks the smallest subnet that fits', () => {
    expect(prefixForHosts(254)).toBe(24);
    expect(prefixForHosts(255)).toBe(23);
    expect(prefixForHosts(2)).toBe(30);
    expect(prefixForHosts(3)).toBe(29);
    expect(hostCount(prefixForHosts(60))).toBe(62);
  });

  test('isPrivate knows the RFC 1918 ranges', () => {
    expect(isPrivate(net('172.31.0.0/16'))).toBe(true);
    expect(isPrivate(net('172.32.0.0/16'))).toBe(false);
    expect(isPrivate(net('0.0.0.0/0'))).toBe(false);
  });
});

describe('findFreeSubnet', () => {
  const range = net('10.0.0.0/24');
  const free = (prefix: number, taken: string[], from?: 'start' | 'end') => {
    const result = findFreeSubnet(range, prefix, taken.map(net), from);
    return result && formatSubnet(result);
  };

  test('returns aligned gaps from the start or the end', () => {
    expect(free(26, [])).toBe('10.0.0.0/26');
    expect(free(26, ['10.0.0.0/30'])).toBe('10.0.0.64/26');
    expect(free(30, ['10.0.0.0/26', '10.0.0.128/25'])).toBe('10.0.0.64/30');
    expect(free(30, [], 'end')).toBe('10.0.0.252/30');
    expect(free(30, ['10.0.0.192/26'], 'end')).toBe('10.0.0.188/30');
  });

  test('returns undefined when nothing fits', () => {
    expect(free(23, [])).toBeUndefined();
    expect(free(25, ['10.0.0.0/30', '10.0.0.128/30'])).toBeUndefined();
    expect(findFreeSubnet(net('0.0.0.0/30'), 30, [net('0.0.0.0/30')], 'end')).toBeUndefined();
  });
});
