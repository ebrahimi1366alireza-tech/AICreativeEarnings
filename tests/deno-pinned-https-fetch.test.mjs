import test from "node:test";
import assert from "node:assert/strict";
import { pinnedDenoHttpsFetch, resolvePinnedPublicIPv4 } from "../supabase/functions/assistant-jobs-worker/deno-pinned-https-fetch.mjs";

test("Deno DNS resolver accepts public IPv4 and rejects special-purpose or mixed answers", async () => {
  const address = await resolvePinnedPublicIPv4("official.example", {
    resolveDnsImpl: async (host, type) => {
      assert.equal(host, "official.example");
      assert.equal(type, "A");
      return ["93.184.216.34", "1.1.1.1"];
    }
  });
  assert.equal(address, "93.184.216.34");

  for (const records of [
    ["127.0.0.1"],
    ["10.2.3.4"],
    ["100.64.0.1"],
    ["169.254.1.1"],
    ["172.16.0.1"],
    ["192.0.0.8"],
    ["192.168.1.2"],
    ["198.18.0.1"],
    ["198.51.100.1"],
    ["203.0.113.1"],
    ["224.0.0.1"],
    ["240.0.0.1"],
    ["2001:4860:4860::8888"],
    ["93.184.216.34", "127.0.0.1"],
    ["93.184.216.34", "2001:4860::1"],
    []
  ]) {
    await assert.rejects(
      resolvePinnedPublicIPv4("official.example", { resolveDnsImpl: async () => records }),
      /destination_dns_(?:not_public|empty)/
    );
  }
  for (const host of ["127.0.0.1", "localhost", "foo.local", "metadata.google.internal"]) {
    await assert.rejects(
      resolvePinnedPublicIPv4(host, { resolveDnsImpl: async () => ["93.184.216.34"] }),
      /destination_host_rejected/
    );
  }
});

test("Deno transport pins TCP to the validated IP and preserves TLS hostname", async () => {
  let connectOptions;
  let tlsOptions;
  let requestText = "";
  const responseBytes = new TextEncoder().encode(
    "HTTP/1.1 200 OK\r\ncontent-type: text/plain\r\ncontent-length: 12\r\nconnection: close\r\n\r\npolicy text!"
  );
  let readOnce = false;
  const response = await pinnedDenoHttpsFetch("https://official.example/policy?lang=en", {}, {
    resolveDnsImpl: async () => ["93.184.216.34"],
    connectImpl: async options => {
      connectOptions = options;
      return { close() {} };
    },
    startTlsImpl: async (_tcp, options) => {
      tlsOptions = options;
      return {
        write: async bytes => {
          requestText += new TextDecoder().decode(bytes);
          return bytes.length;
        },
        read: async buffer => {
          if (readOnce) return null;
          readOnce = true;
          buffer.set(responseBytes);
          return responseBytes.length;
        },
        close() {}
      };
    }
  });
  assert.equal(connectOptions.hostname, "93.184.216.34");
  assert.equal(connectOptions.port, 443);
  assert.equal(tlsOptions.hostname, "official.example");
  assert.match(requestText, /^GET \/policy\?lang=en HTTP\/1\.1\r\n/);
  assert.match(requestText, /Host: official\.example/);
  assert.match(requestText, /Connection: close/);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("connection"), null);
  assert.equal(await response.text(), "policy text!");
});

test("Deno transport decodes bounded chunked responses and rejects unsupported targets before DNS", async () => {
  const raw = new TextEncoder().encode(
    "HTTP/1.1 200 OK\r\ncontent-type: text/plain\r\ntransfer-encoding: chunked\r\n\r\n5\r\nhello\r\n6\r\n world\r\n0\r\n\r\n"
  );
  let readOnce = false;
  const response = await pinnedDenoHttpsFetch("https://official.example/chunked", {}, {
    resolveDnsImpl: async () => ["93.184.216.34"],
    connectImpl: async () => ({ close() {} }),
    startTlsImpl: async () => ({
      write: async bytes => bytes.length,
      read: async buffer => {
        if (readOnce) return null;
        readOnce = true;
        buffer.set(raw);
        return raw.length;
      },
      close() {}
    })
  });
  assert.equal(await response.text(), "hello world");

  let dnsCalls = 0;
  const deps = {
    resolveDnsImpl: async () => { dnsCalls++; return ["93.184.216.34"]; },
    connectImpl: async () => { throw new Error("must_not_connect"); },
    startTlsImpl: async () => { throw new Error("must_not_tls"); }
  };
  await assert.rejects(pinnedDenoHttpsFetch("http://official.example/path", {}, deps), /https_destination_rejected/);
  await assert.rejects(pinnedDenoHttpsFetch("https://user:pass@official.example/path", {}, deps), /https_destination_rejected/);
  await assert.rejects(pinnedDenoHttpsFetch("https://official.example:8443/path", {}, deps), /https_destination_rejected/);
  await assert.rejects(pinnedDenoHttpsFetch("https://official.example/path", { method: "POST" }, deps), /https_destination_rejected/);
  assert.equal(dnsCalls, 0);
});

test("Deno transport aborts stalled DNS before opening a TCP socket", async () => {
  let socketOpened = false;
  let dnsSignal;
  await assert.rejects(
    pinnedDenoHttpsFetch("https://official.example/policy", {}, {
      timeoutMs: 15,
      resolveDnsImpl: (_host, _type, options) => {
        dnsSignal = options.signal;
        return new Promise(() => {});
      },
      connectImpl: async () => { socketOpened = true; throw new Error("must_not_connect"); },
      startTlsImpl: async () => { throw new Error("must_not_tls"); }
    }),
    /request_timeout/
  );
  assert.equal(socketOpened, false);
  assert.equal(dnsSignal.aborted, true);
});


test("Deno transport handles bodyless HTTP statuses without rejecting representation length", async () => {
  const makeDeps = raw => {
    const bytes = new TextEncoder().encode(raw);
    let readOnce = false;
    return {
      resolveDnsImpl: async () => ["93.184.216.34"],
      connectImpl: async () => ({ close() {} }),
      startTlsImpl: async () => ({
        write: async chunk => chunk.length,
        read: async buffer => {
          if (readOnce) return null;
          readOnce = true;
          buffer.set(bytes);
          return bytes.length;
        },
        close() {}
      })
    };
  };

  const noContent = await pinnedDenoHttpsFetch("https://official.example/empty", {}, makeDeps(
    "HTTP/1.1 204 No Content\r\ncontent-length: 0\r\n\r\n"
  ));
  assert.equal(noContent.status, 204);
  assert.equal(await noContent.text(), "");

  const notModified = await pinnedDenoHttpsFetch("https://official.example/cached", {}, makeDeps(
    "HTTP/1.1 304 Not Modified\r\ncontent-length: 1234\r\n\r\n"
  ));
  assert.equal(notModified.status, 304);
  assert.equal(notModified.headers.get("content-length"), "1234");
  assert.equal(await notModified.text(), "");
});

test("Deno transport rejects malformed chunked trailers", async () => {
  const bytes = new TextEncoder().encode(
    "HTTP/1.1 200 OK\r\ntransfer-encoding: chunked\r\n\r\n5\r\nhello\r\n0\r\nmalformed trailer\r\n\r\n"
  );
  let readOnce = false;
  await assert.rejects(
    pinnedDenoHttpsFetch("https://official.example/malformed", {}, {
      resolveDnsImpl: async () => ["93.184.216.34"],
      connectImpl: async () => ({ close() {} }),
      startTlsImpl: async () => ({
        write: async chunk => chunk.length,
        read: async buffer => {
          if (readOnce) return null;
          readOnce = true;
          buffer.set(bytes);
          return bytes.length;
        },
        close() {}
      })
    }),
    /invalid_chunked_trailers/
  );
});


test("Deno transport bounds stalled TCP connect, TLS handshake, and response reads", async () => {
  let tlsStarted = false;
  await assert.rejects(
    pinnedDenoHttpsFetch("https://official.example/connect-timeout", {}, {
      timeoutMs: 15,
      resolveDnsImpl: async () => ["93.184.216.34"],
      connectImpl: () => new Promise(() => {}),
      startTlsImpl: async () => { tlsStarted = true; throw new Error("must_not_start_tls"); }
    }),
    /request_timeout/
  );
  assert.equal(tlsStarted, false);

  let tcpClosed = 0;
  await assert.rejects(
    pinnedDenoHttpsFetch("https://official.example/tls-timeout", {}, {
      timeoutMs: 15,
      resolveDnsImpl: async () => ["93.184.216.34"],
      connectImpl: async () => ({ close() { tcpClosed++; } }),
      startTlsImpl: () => new Promise(() => {})
    }),
    /request_timeout/
  );
  assert.equal(tcpClosed, 1);

  let tlsClosed = 0;
  await assert.rejects(
    pinnedDenoHttpsFetch("https://official.example/read-timeout", {}, {
      timeoutMs: 15,
      resolveDnsImpl: async () => ["93.184.216.34"],
      connectImpl: async () => ({ close() {} }),
      startTlsImpl: async () => ({
        write: async bytes => bytes.length,
        read: () => new Promise(() => {}),
        close() { tlsClosed++; }
      })
    }),
    /request_timeout/
  );
  assert.equal(tlsClosed, 1);
});
