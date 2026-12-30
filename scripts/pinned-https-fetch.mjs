import { lookup as dnsLookup } from "node:dns/promises";
import https from "node:https";
import { BlockList, isIP } from "node:net";

const MAX_RESPONSE_BYTES = 1_000_000;
const blockedIPv4 = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10],
  ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.31.196.0", 24], ["192.52.193.0", 24], ["192.88.99.0", 24],
  ["192.168.0.0", 16], ["192.175.48.0", 24], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]
]) blockedIPv4.addSubnet(network, prefix, "ipv4");

export async function resolvePinnedPublicIPv4(hostname, lookupImpl = dnsLookup) {
  const host = String(hostname || "").toLowerCase();
  if (!host || isIP(host)) throw new Error("destination_host_rejected");
  const records = await lookupImpl(host, { all: true, family: 4, verbatim: true });
  if (!Array.isArray(records) || records.length === 0) throw new Error("destination_dns_empty");
  const addresses = records.map(record => String(record?.address || ""));
  if (addresses.some(address => isIP(address) !== 4 || blockedIPv4.check(address, "ipv4"))) {
    throw new Error("destination_dns_not_public");
  }
  return addresses[0];
}

/**
 * A deliberately narrow HTTPS GET transport. DNS is resolved once, every
 * answer is checked, and the selected IPv4 address is pinned into the socket
 * lookup callback so the connection cannot perform a second DNS resolution.
 * IPv6-only destinations fail closed rather than receiving weaker checks.
 */
export async function pinnedHttpsFetch(input, options = {}, {
  lookupImpl = dnsLookup,
  httpsRequestImpl = https.request,
  maxBytes = MAX_RESPONSE_BYTES,
  timeoutMs = 7_000
} = {}) {
  const url = new URL(String(input));
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443") ||
      (options.method && options.method !== "GET")) {
    throw new Error("https_destination_rejected");
  }
  const startedAt = Date.now();
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const signal = options.signal ? AbortSignal.any([options.signal, timeoutSignal]) : timeoutSignal;
  const abortReason = () => signal.reason || new Error("request_aborted");
  const resolveBeforeAbort = promise => {
    if (signal.aborted) return Promise.reject(abortReason());
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        signal.removeEventListener("abort", onAbort);
        reject(abortReason());
      };
      signal.addEventListener("abort", onAbort, { once: true });
      promise.then(
        value => {
          signal.removeEventListener("abort", onAbort);
          resolve(value);
        },
        error => {
          signal.removeEventListener("abort", onAbort);
          reject(error);
        }
      );
    });
  };
  let dnsDeadlineHandle;
  const dnsDeadline = new Promise((_, reject) => {
    dnsDeadlineHandle = setTimeout(() => reject(new Error("dns_resolution_timeout")), timeoutMs);
  });
  let pinnedAddress;
  try {
    pinnedAddress = await Promise.race([
      resolveBeforeAbort(resolvePinnedPublicIPv4(url.hostname, lookupImpl)),
      dnsDeadline
    ]);
  } finally {
    clearTimeout(dnsDeadlineHandle);
  }
  if (signal.aborted) throw abortReason();
  const remainingMs = Math.max(1, timeoutMs - (Date.now() - startedAt));
  const pinnedLookup = (_hostname, lookupOptions, callback) => {
    if (lookupOptions?.all) callback(null, [{ address: pinnedAddress, family: 4 }]);
    else callback(null, pinnedAddress, 4);
  };

  return await new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error, response) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener("abort", abortRequest);
      if (error) reject(error);
      else resolve(response);
    };
    let request;
    const abortRequest = () => request?.destroy(abortReason());
    try {
      request = httpsRequestImpl({
        protocol: "https:",
        hostname: url.hostname,
        port: 443,
        path: url.pathname + url.search,
        method: "GET",
        headers: options.headers || {},
        servername: url.hostname,
        agent: false,
        lookup: pinnedLookup,
        signal
      }, response => {
        const headers = new Headers();
        for (const [name, value] of Object.entries(response.headers || {})) {
          if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(", ") : String(value));
        }
        const chunks = [];
        let total = 0;
        response.on("data", chunk => {
          if (settled) return;
          const bytes = Buffer.from(chunk);
          total += bytes.length;
          if (total > maxBytes) {
            headers.set("content-length", String(total));
            response.destroy();
            finish(null, new Response(null, { status: response.statusCode || 502, headers }));
            return;
          }
          chunks.push(bytes);
        });
        response.on("end", () => {
          if (settled) return;
          if (!headers.has("content-length")) headers.set("content-length", String(total));
          const status = response.statusCode || 502;
          const body = [204, 205, 304].includes(status) ? null : Buffer.concat(chunks);
          finish(null, new Response(body, { status, headers }));
        });
        response.on("error", error => finish(error));
        response.on("aborted", () => finish(new Error("response_aborted")));
      });
      request.setTimeout?.(remainingMs, () => request.destroy(new Error("request_timeout")));
      signal.addEventListener("abort", abortRequest, { once: true });
      request.on("error", error => finish(error));
      request.end();
    } catch (error) {
      finish(error);
    }
  });
}
