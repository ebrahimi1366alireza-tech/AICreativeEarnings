import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { pinnedHttpsFetch, resolvePinnedPublicIPv4 } from "../scripts/pinned-https-fetch.mjs";

test("resolves and pins a reviewed public IPv4 address", async () => {
  const address = await resolvePinnedPublicIPv4("work.example", async (host, options) => {
    assert.equal(host, "work.example");
    assert.equal(options.family, 4);
    assert.equal(options.all, true);
    return [{ address: "93.184.216.34", family: 4 }];
  });
  assert.equal(address, "93.184.216.34");
});

test("rejects private, loopback, link-local, reserved, and mixed DNS answers", async () => {
  for (const address of ["10.1.2.3", "127.0.0.1", "169.254.10.20", "192.168.1.2", "192.31.196.1", "192.52.193.1", "192.175.48.1", "198.51.100.9", "224.0.0.1"]) {
    await assert.rejects(
      resolvePinnedPublicIPv4("work.example", async () => [{ address, family: 4 }]),
      /destination_dns_not_public/
    );
  }
  await assert.rejects(
    resolvePinnedPublicIPv4("work.example", async () => [
      { address: "93.184.216.34", family: 4 },
      { address: "127.0.0.1", family: 4 }
    ]),
    /destination_dns_not_public/
  );
});

test("rejects empty, IPv6-only, and literal-IP DNS targets", async () => {
  await assert.rejects(
    resolvePinnedPublicIPv4("work.example", async () => []),
    /destination_dns_empty/
  );
  await assert.rejects(
    resolvePinnedPublicIPv4("work.example", async () => [{ address: "2001:4860:4860::8888", family: 6 }]),
    /destination_dns_not_public/
  );
  await assert.rejects(resolvePinnedPublicIPv4("93.184.216.34"), /destination_host_rejected/);
});

test("HTTPS socket uses the prevalidated IP while retaining hostname for TLS", async () => {
  let requestOptions;
  const response = await pinnedHttpsFetch("https://work.example/policy?lang=en", {
    method: "GET",
    headers: { Accept: "text/html" }
  }, {
    lookupImpl: async () => [{ address: "93.184.216.34", family: 4 }],
    httpsRequestImpl: (options, onResponse) => {
      requestOptions = options;
      const request = new EventEmitter();
      request.setTimeout = () => {};
      request.end = () => {
        const incoming = new EventEmitter();
        incoming.statusCode = 200;
        incoming.headers = { "content-type": "text/html", "content-length": "12" };
        onResponse(incoming);
        queueMicrotask(() => {
          incoming.emit("data", Buffer.from("policy text!"));
          incoming.emit("end");
        });
      };
      request.destroy = error => request.emit("error", error);
      return request;
    }
  });

  assert.equal(requestOptions.hostname, "work.example");
  assert.equal(requestOptions.servername, "work.example");
  assert.equal(requestOptions.path, "/policy?lang=en");
  assert.equal(requestOptions.agent, false);
  const resolved = await new Promise((resolve, reject) => {
    requestOptions.lookup("work.example", {}, (error, address, family) => {
      if (error) reject(error);
      else resolve({ address, family });
    });
  });
  assert.deepEqual(resolved, { address: "93.184.216.34", family: 4 });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "policy text!");
});

test("refuses non-HTTPS, credentialed, nonstandard-port, and non-GET requests before DNS", async () => {
  let dnsCalls = 0;
  const options = {
    lookupImpl: async () => { dnsCalls += 1; return [{ address: "93.184.216.34", family: 4 }]; },
    httpsRequestImpl: () => { throw new Error("socket_must_not_open"); }
  };
  await assert.rejects(pinnedHttpsFetch("http://work.example/a", {}, options), /https_destination_rejected/);
  await assert.rejects(pinnedHttpsFetch("https://user:pass@work.example/a", {}, options), /https_destination_rejected/);
  await assert.rejects(pinnedHttpsFetch("https://work.example:8443/a", {}, options), /https_destination_rejected/);
  await assert.rejects(pinnedHttpsFetch("https://work.example/a", { method: "POST" }, options), /https_destination_rejected/);
  assert.equal(dnsCalls, 0);
});

test("aborts a stalled DNS lookup before opening an HTTPS socket", async () => {
  let socketOpened = false;
  await assert.rejects(
    pinnedHttpsFetch("https://work.example/policy", { signal: AbortSignal.timeout(15) }, {
      lookupImpl: () => new Promise(() => {}),
      httpsRequestImpl: () => {
        socketOpened = true;
        throw new Error("socket_must_not_open");
      },
      timeoutMs: 100
    }),
    /TimeoutError|aborted|timed out/i
  );
  assert.equal(socketOpened, false);
});

test("handles bodyless HTTPS success statuses without constructing an invalid Response", async () => {
  const response = await pinnedHttpsFetch("https://work.example/empty", {}, {
    lookupImpl: async () => [{ address: "93.184.216.34", family: 4 }],
    httpsRequestImpl: (_options, onResponse) => {
      const request = new EventEmitter();
      request.setTimeout = () => {};
      request.end = () => {
        const incoming = new EventEmitter();
        incoming.statusCode = 204;
        incoming.headers = {};
        onResponse(incoming);
        queueMicrotask(() => incoming.emit("end"));
      };
      request.destroy = error => request.emit("error", error);
      return request;
    }
  });
  assert.equal(response.status, 204);
  assert.equal(await response.text(), "");
});
