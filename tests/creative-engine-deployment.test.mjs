import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const service = readFileSync(new URL("../deploy/creative-engine/creative-engine-worker.service.example", import.meta.url), "utf8");
const proxy = readFileSync(new URL("../deploy/creative-engine/Caddyfile.example", import.meta.url), "utf8");
const env = readFileSync(new URL("../deploy/creative-engine/worker.env.example", import.meta.url), "utf8");
const guide = readFileSync(new URL("../deploy/creative-engine/README.md", import.meta.url), "utf8");

test("systemd worker runs unprivileged with narrowly scoped persistent writes", () => {
  assert.match(service, /User=creative-engine/);
  assert.match(service, /Group=creative-engine/);
  assert.match(service, /NoNewPrivileges=true/);
  assert.match(service, /ProtectSystem=strict/);
  assert.match(service, /ProtectHome=true/);
  assert.match(service, /ProtectProc=invisible/);
  assert.match(service, /ProcSubset=pid/);
  assert.match(service, /RestrictSUIDSGID=true/);
  assert.match(service, /RestrictRealtime=true/);
  assert.match(service, /TasksMax=128/);
  assert.match(service, /LimitNOFILE=4096/);
  assert.match(service, /UMask=0077/);
  assert.match(service, /ReadWritePaths=\/var\/lib\/creative-engine\/queue \/var\/lib\/creative-engine\/assets/);
  assert.doesNotMatch(service, /PrivateNetwork=true|0\.0\.0\.0/);
});

test("HTTPS reverse proxy forwards only to the loopback worker listener", () => {
  assert.match(proxy, /creative-worker\.example\.com/);
  assert.match(proxy, /reverse_proxy 127\.0\.0\.1:8787/);
  assert.match(proxy, /Strict-Transport-Security/);
  assert.match(proxy, /X-Content-Type-Options nosniff/);
  assert.doesNotMatch(proxy, /reverse_proxy https?:\/\/[^\s]+/);
});

test("worker environment template is secret-free and keeps inference endpoints local", () => {
  for (const name of ["CREATIVE_QUEUE_ENCRYPTION_KEY", "CREATIVE_ASSET_ENCRYPTION_KEY", "CREATIVE_WORKER_API_SECRET"]) {
    assert.match(env, new RegExp("^" + name + "=$", "m"));
  }
  assert.match(env, /CREATIVE_WORKER_API_BIND=127\.0\.0\.1/);
  assert.match(env, /CREATIVE_LOCAL_RUNTIME_URL=http:\/\/127\.0\.0\.1:11434/);
  assert.doesNotMatch(env, /sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|BEGIN (RSA|OPENSSH) PRIVATE KEY/);
});

test("deployment guide separates worker secrets from app-server HTTPS configuration", () => {
  assert.match(guide, /generate three independent 32-byte secrets/i);
  assert.match(guide, /Only after the HTTPS hostname is live and verified/);
  assert.match(guide, /CREATIVE_WORKER_API_URL=https:\/\//);
  assert.match(guide, /No paid API, cloud GPU, paid fallback/);
});
