// What identifies a client in a limit per IP address: an IPv6 client usually owns a whole /64 block, and would
// get new counters by changing address inside it.
import { isIPv6 } from 'node:net';

const IPV4_MAPPED_PREFIX = /^::ffff:(?=[\d.]+$)/iu;
const IPV6_GROUPS = 8;
const NETWORK_GROUPS = 4;

// The eight groups of an IPv6 address, without leading zeros.
function ipv6Groups(address: string): string[] {
  // The URL parser gives one spelling per address: lower case, no leading zeros, no IPv4 notation.
  const [withoutZone = ''] = address.split('%', 1);
  const normalized = new URL(`http://[${withoutZone}]`).hostname.slice(1, -1);
  const [start = [], end = []] = normalized
    .split('::')
    .map((part) => (part === '' ? [] : part.split(':')));
  const zeros = Array.from({ length: IPV6_GROUPS - start.length - end.length }, () => '0');
  return [...start, ...zeros, ...end];
}

// An IPv4 address as it is, an IPv6 address as its /64 block.
export function clientNetwork(ip: string): string {
  // A server listening on IPv6 sees an IPv4 client as ::ffff:203.0.113.7.
  const address = ip.replace(IPV4_MAPPED_PREFIX, '');
  if (!isIPv6(address)) {
    return address;
  }
  const network = ipv6Groups(address).slice(0, NETWORK_GROUPS);
  // Special addresses (::1...) start with zeros without sharing a network.
  return network.every((group) => group === '0') ? address : `${network.join(':')}::/64`;
}
