export function classifyProviderPreflight(response) {
  const status = Number(response?.status);
  if (status === 429) {
    return { action: "skip", reason: "provider_rate_limited", providerStatus: status };
  }
  if (status === 503) {
    return { action: "skip", reason: "provider_unavailable", providerStatus: status };
  }
  if (response?.ok === true && status >= 200 && status < 300) {
    return { action: "run", providerStatus: status };
  }
  return { action: "fail", reason: "provider_preflight_failed", providerStatus: status };
}
