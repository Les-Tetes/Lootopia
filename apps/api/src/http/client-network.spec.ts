import { describe, expect, it } from '@jest/globals';

import { clientNetwork } from './client-network';

const IPV4 = '203.0.113.7';
// The same address, written as the last two groups of an IPv6 address.
const IPV4_AS_GROUPS = 'cb00:7107';

describe('clientNetwork', () => {
  it('clientNetwork_ipv4Address_isKeptWhole', () => {
    expect(clientNetwork(IPV4)).toBe(IPV4);
  });

  // A server listening on IPv6 sees an IPv4 client this way: each one must keep its own counter.
  it('clientNetwork_ipv4MappedAddress_isTheIpv4Address', () => {
    expect(clientNetwork(`::ffff:${IPV4}`)).toBe(IPV4);
    expect(clientNetwork(`::FFFF:${IPV4}`)).toBe(IPV4);
  });

  it.each([
    '2001:db8:1:2::1',
    '2001:db8:1:2:ffff:ffff:ffff:ffff',
    '2001:db8:0001:0002:0000:0000:0000:000A',
    '2001:db8:1:2::203.0.113.7',
    '2001:db8:1:2::1%eth0',
  ])('clientNetwork_%s_isIts64BitPrefix', (ip) => {
    expect(clientNetwork(ip)).toBe('2001:db8:1:2::/64');
  });

  it('clientNetwork_zerosInThePrefix_areNotLost', () => {
    expect(clientNetwork('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(clientNetwork('2001:db8:0:1::1')).toBe('2001:db8:0:1::/64');
  });

  // ::1 and the other special addresses share the prefix zero, but not a network.
  it('clientNetwork_specialAddresses_areKeptWhole', () => {
    expect(clientNetwork('::1')).toBe('::1');
    const mapped = `::ffff:${IPV4_AS_GROUPS}`;
    expect(clientNetwork(mapped)).toBe(mapped);
  });

  it('clientNetwork_notAnAddress_isKeptAsIs', () => {
    expect(clientNetwork('unknown')).toBe('unknown');
  });
});
