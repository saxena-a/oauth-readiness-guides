import "server-only";
import { BlockList, isIPv4, isIPv6 } from "node:net";

const BLOCKED_IPV4_SUBNETS: ReadonlyArray<readonly [string, number]> = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  // CGNAT, which also holds Alibaba Cloud's metadata address 100.100.100.200.
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  // Link-local, which holds the AWS, GCP and Azure metadata address 169.254.169.254.
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

// IPv6 is allowlisted to global unicast, which already excludes loopback, unique local
// (including AWS metadata fd00:ec2::254), link-local, multicast, IPv4-mapped and NAT64.
const GLOBAL_UNICAST_IPV6: readonly [string, number] = ["2000::", 3];

// Special-purpose blocks inside 2000::/3: Teredo and IETF assignments, documentation, 6to4.
// Teredo and 6to4 embed IPv4 addresses that may be private.
const BLOCKED_IPV6_SUBNETS: ReadonlyArray<readonly [string, number]> = [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
];

const blockedIpv4 = subnetList(BLOCKED_IPV4_SUBNETS, "ipv4");
const blockedIpv6 = subnetList(BLOCKED_IPV6_SUBNETS, "ipv6");
const globalUnicastIpv6 = subnetList([GLOBAL_UNICAST_IPV6], "ipv6");

export function isPublicAddress(address: string): boolean {
  if (isIPv4(address)) return !blockedIpv4.check(address, "ipv4");
  if (isIPv6(address)) {
    return globalUnicastIpv6.check(address, "ipv6") && !blockedIpv6.check(address, "ipv6");
  }
  return false;
}

function subnetList(
  subnets: ReadonlyArray<readonly [string, number]>,
  family: "ipv4" | "ipv6",
): BlockList {
  const list = new BlockList();
  for (const [network, prefix] of subnets) list.addSubnet(network, prefix, family);
  return list;
}
