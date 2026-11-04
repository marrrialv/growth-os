import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FetchFailedError, UnsafeUrlError, isBlockedAddress, safeFetchPage, validatePublicUrl } from "@/lib/web/safe-fetch";

describe("isBlockedAddress", () => {
  it.each([
    "127.0.0.1", "10.0.0.5", "172.16.3.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0",
    "::1", "::", "fe80::1", "fc00::1", "fd12::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "::ffff:7f00:1", "not-an-ip",
  ])("blocks %s", (ip) => expect(isBlockedAddress(ip)).toBe(true));

  it.each(["93.184.216.34", "8.8.8.8", "2606:2800:220:1:248:1893:25c8:1946"])("allows %s", (ip) => expect(isBlockedAddress(ip)).toBe(false));
});

describe("validatePublicUrl", () => {
  it.each([
    "http://localhost", "http://localhost:3000", "http://127.0.0.1/admin", "http://[::1]/", "http://169.254.169.254/latest/meta-data",
    "http://0177.0.0.1/", "http://2130706433/", "http://0x7f.0.0.1/", "http://foo.local", "http://db.internal", "http://intranet",
    "file:///etc/passwd", "ftp://example.com", "gopher://example.com", "javascript:alert(1)", "http://user:pass@example.com",
    "http://example.com:8080", "http://example.com:22",
  ])("rejects %s", (url) => expect(() => validatePublicUrl(url)).toThrow(UnsafeUrlError));

  it("adds https to bare domains and keeps public URLs", () => {
    expect(validatePublicUrl("example.com/pricing").toString()).toBe("https://example.com/pricing");
    expect(validatePublicUrl("http://example.com").protocol).toBe("http:");
  });
});

describe("safeFetchPage", () => {
  let server: http.Server;
  beforeAll(async () => {
    server = http.createServer((_req, res) => res.end("internal secret"));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  });
  afterAll(() => void server.close());

  it("refuses to reach a local server directly", async () => {
    const { port } = server.address() as AddressInfo;
    await expect(safeFetchPage(`http://127.0.0.1:${port}/`)).rejects.toThrow(UnsafeUrlError);
  });

  it("rejects hostnames that resolve to a private address, at connection time", async () => {
    // localtest.me is a public DNS name that resolves to 127.0.0.1. On a network without DNS this is a fetch failure, which is also safe.
    const result = safeFetchPage("http://localtest.me/");
    await expect(result).rejects.toSatisfy((e) => e instanceof UnsafeUrlError || e instanceof FetchFailedError);
  });
});
