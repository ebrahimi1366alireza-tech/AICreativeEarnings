const MAX_RESPONSE_BYTES = 1_000_000;
const MAX_HEADER_BYTES = 32_768;
const FETCH_TIMEOUT_MS = 7_000;

const BLOCKED_V4 = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10],
  ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.31.196.0", 24],
  ["192.52.193.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16],
  ["192.175.48.0", 24], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]
];

function ipv4Number(value) {
  const parts = String(value).split(".");
  if (parts.length !== 4) return null;
  let result = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    result = (result * 256 + octet) >>> 0;
  }
  return result >>> 0;
}

function inCidr(address, network, prefix) {
  const ip = ipv4Number(address);
  const base = ipv4Number(network);
  if (ip === null || base === null) return false;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return (ip & mask) === (base & mask);
}

function isPublicIPv4(address) {
  return ipv4Number(address) !== null &&
    !BLOCKED_V4.some(([network, prefix]) => inCidr(address, network, prefix));
}

export async function resolvePinnedPublicIPv4(hostname, {
  resolveDnsImpl = (host, recordType, options) => Deno.resolveDns(host, recordType, options),
  signal
} = {}) {
  const host = String(hostname || "").toLowerCase().replace(/\.$/, "");
  if (!host || ipv4Number(host) !== null || host.includes(":") ||
      host === "localhost" || host.endsWith(".localhost") ||
      host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("destination_host_rejected");
  }
  const records = await resolveDnsImpl(host, "A", signal ? { signal } : undefined);
  if (!Array.isArray(records) || records.length === 0) throw new Error("destination_dns_empty");
  const addresses = records.map(String);
  if (addresses.some(address => !isPublicIPv4(address))) {
    throw new Error("destination_dns_not_public");
  }
  return addresses[0];
}

function concatBytes(chunks, total) {
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}

function findHeaderEnd(bytes) {
  for (let i = 0; i <= bytes.length - 4; i++) {
    if (bytes[i] === 13 && bytes[i + 1] === 10 && bytes[i + 2] === 13 && bytes[i + 3] === 10) return i;
  }
  return -1;
}

function decodeChunked(input) {
  const chunks = [];
  let cursor = 0;
  let total = 0;
  while (cursor < input.length) {
    let lineEnd = -1;
    for (let i = cursor; i < input.length - 1; i++) {
      if (input[i] === 13 && input[i + 1] === 10) { lineEnd = i; break; }
    }
    if (lineEnd < 0) throw new Error("invalid_chunked_response");
    const line = new TextDecoder().decode(input.subarray(cursor, lineEnd));
    const sizeToken = line.split(";", 1)[0].trim();
    if (!/^[0-9a-f]+$/i.test(sizeToken)) throw new Error("invalid_chunked_response");
    const size = Number.parseInt(sizeToken, 16);
    cursor = lineEnd + 2;
    if (size === 0) {
      if (input[cursor] === 13 && input[cursor + 1] === 10) {
        if (cursor + 2 !== input.length) throw new Error("invalid_chunked_trailers");
        return concatBytes(chunks, total);
      }
      const trailerBytes = input.subarray(cursor);
      const trailerEnd = findHeaderEnd(trailerBytes);
      if (trailerEnd < 0 || cursor + trailerEnd + 4 !== input.length) {
        throw new Error("invalid_chunked_trailers");
      }
      const trailerLines = new TextDecoder("latin1").decode(trailerBytes.subarray(0, trailerEnd)).split("\r\n");
      for (const trailer of trailerLines) {
        const colon = trailer.indexOf(":");
        const name = colon > 0 ? trailer.slice(0, colon).trim().toLowerCase() : "";
        if (!/^[a-z0-9!#$%&'*+.^_|~-]+$/.test(name)) throw new Error("invalid_chunked_trailers");
      }
      return concatBytes(chunks, total);
    }
    if (!Number.isSafeInteger(size) || size < 0 || cursor + size + 2 > input.length) {
      throw new Error("invalid_chunked_response");
    }
    chunks.push(input.subarray(cursor, cursor + size));
    total += size;
    cursor += size;
    if (input[cursor] !== 13 || input[cursor + 1] !== 10) throw new Error("invalid_chunked_response");
    cursor += 2;
    if (total > MAX_RESPONSE_BYTES) throw new Error("response_too_large");
  }
  throw new Error("invalid_chunked_response");
}

function parseHttpResponse(bytes) {
  const headerEnd = findHeaderEnd(bytes);
  if (headerEnd < 0 || headerEnd > MAX_HEADER_BYTES) throw new Error("invalid_http_headers");
  const rawHeaders = new TextDecoder("latin1").decode(bytes.subarray(0, headerEnd));
  const lines = rawHeaders.split("\r\n");
  const statusMatch = /^HTTP\/1\.[01] (\d{3})(?:\s|$)/.exec(lines.shift() || "");
  if (!statusMatch) throw new Error("invalid_http_status");
  const status = Number(statusMatch[1]);
  if (status < 200 || status > 599) throw new Error("unsupported_http_status");
  const headers = new Headers();
  for (const line of lines) {
    const colon = line.indexOf(":");
    if (colon <= 0) throw new Error("invalid_http_headers");
    const name = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (!/^[a-z0-9!#$%&'*+.^_|~-]+$/.test(name)) throw new Error("invalid_http_headers");
    headers.append(name, value);
  }
  const noBodyStatus = [204, 205, 304].includes(status);
  let body = noBodyStatus ? new Uint8Array(0) : bytes.subarray(headerEnd + 4);
  const transferEncoding = (headers.get("transfer-encoding") || "").trim().toLowerCase();
  const contentEncoding = (headers.get("content-encoding") || "").trim().toLowerCase();
  if (!noBodyStatus) {
    if (contentEncoding && contentEncoding !== "identity") throw new Error("unsupported_content_encoding");
    if (transferEncoding) {
      if (transferEncoding !== "chunked") throw new Error("unsupported_transfer_encoding");
      body = decodeChunked(body);
    } else {
      const declared = headers.get("content-length");
      if (declared !== null) {
        if (!/^\d+$/.test(declared) || Number(declared) > MAX_RESPONSE_BYTES || body.length < Number(declared)) {
          throw new Error("invalid_content_length");
        }
        body = body.subarray(0, Number(declared));
      }
    }
  }
  if (body.byteLength > MAX_RESPONSE_BYTES) throw new Error("response_too_large");
  for (const name of ["connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade"]) {
    headers.delete(name);
  }
  if (status === 204 || status === 205) headers.delete("content-length");
  else if (status !== 304) headers.set("content-length", String(body.byteLength));
  return new Response(noBodyStatus ? null : body, { status, headers });
}

/**
 * HTTPS GET transport for Deno/Supabase Edge. DNS is resolved once, every A
 * record is checked, TCP connects to the selected literal IP, then TLS starts
 * with the original hostname so SNI and certificate validation remain intact.
 * No ambient fetch, proxy, redirect following, or non-GET method is used.
 */
export async function pinnedDenoHttpsFetch(input, options = {}, deps = {}) {
  const url = new URL(String(input));
  if (url.protocol !== "https:" || url.username || url.password ||
      (url.port && url.port !== "443") || (options.method && options.method !== "GET")) {
    throw new Error("https_destination_rejected");
  }
  const timeoutMs = Number.isFinite(deps.timeoutMs) ? deps.timeoutMs : FETCH_TIMEOUT_MS;
  const resolveDnsImpl = deps.resolveDnsImpl || ((host, type) => Deno.resolveDns(host, type));
  const connectImpl = deps.connectImpl || (args => Deno.connect(args));
  const startTlsImpl = deps.startTlsImpl || ((conn, args) => Deno.startTls(conn, args));
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort(options.signal?.reason || new Error("request_aborted"));
  if (options.signal?.aborted) abortFromCaller();
  else options.signal?.addEventListener("abort", abortFromCaller, { once: true });
  const timeout = setTimeout(() => controller.abort(new Error("request_timeout")), timeoutMs);
  let tcp = null;
  let tls = null;
  const close = () => {
    const tlsConnection = tls;
    const tcpConnection = tcp;
    tls = null;
    tcp = null;
    try { tlsConnection?.close(); } catch {}
    try { tcpConnection?.close(); } catch {}
  };
  const onAbort = () => close();
  controller.signal.addEventListener("abort", onAbort, { once: true });
  const withDeadline = promise => new Promise((resolve, reject) => {
    if (controller.signal.aborted) {
      reject(controller.signal.reason || new Error("request_aborted"));
      return;
    }
    const onAbort = () => {
      controller.signal.removeEventListener("abort", onAbort);
      reject(controller.signal.reason || new Error("request_aborted"));
    };
    controller.signal.addEventListener("abort", onAbort, { once: true });
    Promise.resolve(promise).then(
      value => {
        controller.signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      error => {
        controller.signal.removeEventListener("abort", onAbort);
        reject(error);
      }
    );
  });
  try {
    const address = await withDeadline(resolvePinnedPublicIPv4(url.hostname, { resolveDnsImpl, signal: controller.signal }));
    if (controller.signal.aborted) throw controller.signal.reason;
    const tcpPromise = connectImpl({ hostname: address, port: 443, transport: "tcp", signal: controller.signal });
    try {
      tcp = await withDeadline(tcpPromise);
    } catch (error) {
      tcpPromise.then(connection => { try { connection.close(); } catch {} }).catch(() => {});
      throw error;
    }
    const tlsPromise = startTlsImpl(tcp, { hostname: url.hostname });
    try {
      tls = await withDeadline(tlsPromise);
    } catch (error) {
      tlsPromise.then(connection => { try { connection.close(); } catch {} }).catch(() => {});
      throw error;
    }
    tcp = null; // startTls consumes the original connection.
    const requestPath = url.pathname + url.search;
    const request = [
      "GET " + requestPath + " HTTP/1.1",
      "Host: " + url.hostname,
      "Accept: text/html,text/plain,application/xhtml+xml",
      "Accept-Encoding: identity",
      "User-Agent: CreativeOps-Evidence-Checker/1.0",
      "Connection: close",
      "",
      ""
    ].join("\r\n");
    const requestBytes = new TextEncoder().encode(request);
    let written = 0;
    while (written < requestBytes.length) {
      if (controller.signal.aborted) throw controller.signal.reason;
      const count = await withDeadline(tls.write(requestBytes.subarray(written)));
      if (!Number.isInteger(count) || count <= 0) throw new Error("request_write_failed");
      written += count;
    }
    const chunks = [];
    let total = 0;
    const buffer = new Uint8Array(16_384);
    while (true) {
      if (controller.signal.aborted) throw controller.signal.reason;
      const count = await withDeadline(tls.read(buffer));
      if (count === null) break;
      if (!Number.isInteger(count) || count < 0) throw new Error("response_read_failed");
      if (count === 0) continue;
      const chunk = buffer.slice(0, count);
      chunks.push(chunk);
      total += count;
      if (total > MAX_RESPONSE_BYTES + MAX_HEADER_BYTES) throw new Error("response_too_large");
    }
    return parseHttpResponse(concatBytes(chunks, total));
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener("abort", abortFromCaller);
    controller.signal.removeEventListener("abort", onAbort);
    close();
  }
}
