const ALLOWED_HOSTS = new Set(["laborx.com","www.laborx.com","cryptotask.org","www.cryptotask.org","earn.superteam.fun","worqen.com","www.worqen.com"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALLOWED_KEYS = new Set(["version","kind","jobId","ownerId","consent","targetUrl","operations"]);

export function validatePublicReadOnlyUrl(input) {
  if (typeof input !== "string" || input.length < 1 || input.length > 2048) return { ok: false, reason: "invalid_url_length_or_type" };
  let url;
  try { url = new URL(input); } catch { return { ok: false, reason: "malformed_url" }; }
  if (url.protocol !== "https:" || url.username || url.password) return { ok: false, reason: "https_without_credentials_required" };
  if (url.port && url.port !== "443") return { ok: false, reason: "nonstandard_port_blocked" };
  if (!ALLOWED_HOSTS.has(url.hostname.toLowerCase())) return { ok: false, reason: "host_not_allowlisted" };
  url.hash = "";
  return { ok: true, url: url.toString() };
}

export function validateObscuraBrowserJob(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, reason: "job_must_be_an_object" };
  if (Object.keys(input).some((key) => !ALLOWED_KEYS.has(key))) return { ok: false, reason: "unexpected_job_field" };
  if (input.version !== 1 || input.kind !== "public_readonly_page") return { ok: false, reason: "unsupported_job_version_or_kind" };
  if (typeof input.jobId !== "string" || !UUID.test(input.jobId) || typeof input.ownerId !== "string" || !UUID.test(input.ownerId)) return { ok: false, reason: "valid_job_and_owner_ids_required" };
  if (input.consent !== true) return { ok: false, reason: "explicit_user_consent_required" };
  if (!Array.isArray(input.operations) || input.operations.length < 1 || input.operations.some((op) => !["navigate","snapshot","extract_links","extract_text"].includes(op))) return { ok: false, reason: "read_only_operations_only" };
  const target = validatePublicReadOnlyUrl(input.targetUrl);
  if (!target.ok) return target;
  return { ok: true, value: Object.freeze({ version: 1, kind: "public_readonly_page", jobId: input.jobId, ownerId: input.ownerId, consent: true, targetUrl: target.url, operations: [...new Set(input.operations)] }) };
}

export function validateObscuraRedirectChain(urls) {
  if (!Array.isArray(urls) || urls.length < 1 || urls.length > 10) return { ok: false, reason: "redirect_chain_length_invalid" };
  const normalized = [];
  for (const candidate of urls) {
    const checked = validatePublicReadOnlyUrl(candidate);
    if (!checked.ok) return { ok: false, reason: "redirect_blocked", detail: checked.reason };
    normalized.push(checked.url);
  }
  return { ok: true, urls: normalized };
}
