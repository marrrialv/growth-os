import "server-only";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";

/**
 * Fetches public web pages only. Rejects non-http(s) schemes, non-standard ports,
 * credentials in URLs, internal hostnames and private address ranges. Addresses are
 * validated inside the connection's DNS lookup, so a hostname can't pass a check and
 * then rebind to an internal address. Every redirect is revalidated the same way.
 */

export class UnsafeUrlError extends Error {}
export class FetchFailedError extends Error {}

const blocked = new net.BlockList();
for (const [addr, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(addr, prefix, "ipv4");
}
for (const [addr, prefix] of [
  ["::", 128], ["::1", 128], ["64:ff9b::", 96], ["100::", 64], ["2001:db8::", 32],
  ["fc00::", 7], ["fe80::", 10], ["ff00::", 8],
] as const) {
  blocked.addSubnet(addr, prefix, "ipv6");
}

export function isBlockedAddress(ip: string) {
  const family = net.isIP(ip);
  if (family === 0) return true;
  if (family === 4) return blocked.check(ip, "ipv4");
  const lower = ip.toLowerCase();
  const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return blocked.check(mapped[1], "ipv4");
  // Hex-form IPv4-mapped addresses (::ffff:7f00:1) are never legitimate targets.
  if (lower.startsWith("::ffff:")) return true;
  return blocked.check(ip, "ipv6");
}

const BLOCKED_HOST = /(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain)$/i;

/** Normalizes user input into a URL and applies all static checks. Throws UnsafeUrlError. */
export function validatePublicUrl(input: string): URL {
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(input.trim()) ? input.trim() : `https://${input.trim()}`);
  } catch {
    throw new UnsafeUrlError("That doesn't look like a valid URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new UnsafeUrlError("Only http and https URLs can be analyzed.");
  if (url.username || url.password) throw new UnsafeUrlError("URLs with credentials can't be analyzed.");
  if (url.port && url.port !== "80" && url.port !== "443") throw new UnsafeUrlError("Only standard web ports can be analyzed.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host)) {
    if (isBlockedAddress(host)) throw new UnsafeUrlError("Private or internal addresses can't be analyzed.");
  } else if (BLOCKED_HOST.test(host) || !host.includes(".")) {
    throw new UnsafeUrlError("Private or internal addresses can't be analyzed.");
  }
  return url;
}

type LookupCallback = (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void;

function safeLookup(hostname: string, options: { all?: boolean } | number, callback: LookupCallback) {
  dnsLookup(hostname, { all: true }, (err, addresses) => {
    if (err) return callback(err, "");
    if (!addresses.length || addresses.some((a) => isBlockedAddress(a.address))) {
      return callback(new UnsafeUrlError("This host resolves to a private address.") as NodeJS.ErrnoException, "");
    }
    if (typeof options === "object" && options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
}

const MAX_BYTES = 2_500_000;
const TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 4;

export type FetchedPage = { finalUrl: string; status: number; contentType: string; body: string };

function requestOnce(url: URL): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const req = client.request(
      url,
      {
        method: "GET",
        lookup: safeLookup as unknown as net.LookupFunction,
        timeout: TIMEOUT_MS,
        headers: {
          "User-Agent": "GrowthOS-Audit/1.0 (website analysis)",
          Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
          "Accept-Encoding": "identity",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, headers: res.headers, body: "" });
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) {
            // Keep what we have: page content past 2.5 MB doesn't change the analysis.
            res.destroy();
            return resolve({ status, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") });
          }
          chunks.push(chunk);
        });
        res.on("end", () => resolve({ status, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new FetchFailedError("The site took too long to respond.")));
    req.on("error", reject);
    req.end();
  });
}

export async function safeFetchPage(input: string): Promise<FetchedPage> {
  let url = validatePublicUrl(input);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let res;
    try {
      res = await requestOnce(url);
    } catch (error) {
      if (error instanceof UnsafeUrlError || error instanceof FetchFailedError) throw error;
      throw new FetchFailedError("We couldn't reach that website. Check the URL and try again.");
    }
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.location;
      if (!location) throw new FetchFailedError("The site returned a redirect without a destination.");
      url = validatePublicUrl(new URL(location, url).toString());
      continue;
    }
    if (res.status >= 400) {
      throw new FetchFailedError(
        res.status === 403 || res.status === 429
          ? `The site blocked automated access (HTTP ${res.status}), so nothing could be verified.`
          : `The site responded with HTTP ${res.status}.`,
      );
    }
    const contentType = String(res.headers["content-type"] ?? "");
    if (contentType && !/html|xml|text\/plain/i.test(contentType)) {
      throw new FetchFailedError("That URL doesn't point to a web page.");
    }
    return { finalUrl: url.toString(), status: res.status, contentType, body: res.body };
  }
  throw new FetchFailedError("The site redirected too many times.");
}
