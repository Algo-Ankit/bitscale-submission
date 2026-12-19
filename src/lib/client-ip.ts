import { isIP } from "node:net";

const MAX_HEADER_LENGTH = 200;
const PLATFORM_HEADERS = ["x-real-ip", "x-vercel-forwarded-for", "x-forwarded-for"] as const;

export function trustsPlatformHeaders(env: Record<string, string | undefined>): boolean {
  return env.VERCEL === "1" || Boolean(env.VERCEL_ENV);
}

export function clientKey(headers: Headers, trusted: boolean): string {
  if (!trusted) return "untrusted";
  for (const name of PLATFORM_HEADERS) {
    const value = headers.get(name);
    if (!value || value.length > MAX_HEADER_LENGTH) continue;
    const key = normalize(value.split(",")[0].trim());
    if (key) return key;
  }
  return "unknown";
}

function normalize(address: string): string | null {
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(address);
  if (mapped && isIP(mapped[1]) === 4) return mapped[1];
  const version = isIP(address);
  if (version === 4) return address;
  if (version === 6) return `${expandIpv6(address).slice(0, 4).join(":")}::/64`;
  return null;
}

function expandIpv6(address: string): string[] {
  const [head, tail = ""] = address.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = address.includes("::") && tail ? tail.split(":") : [];
  const groups = address.includes("::") ? [...left, ...Array(8 - left.length - right.length).fill("0"), ...right] : left;
  return groups.map((group) => String(parseInt(group, 16).toString(16)));
}
