export async function runProviderDiagnosticProbe({ testProvider = false, providerReady = false, modelClient } = {}) {
  let providerConnectivity = "not_tested";
  let providerHttpStatus = null;

  if (testProvider && providerReady) {
    if (!modelClient || typeof modelClient.complete !== "function") {
      providerConnectivity = "client_unavailable";
    } else {
      const probe = await modelClient.complete({
        system: "Reply with exactly OK. This is a connectivity check. Do not include any other text.",
        user: "Connectivity check. Reply with exactly OK.",
        maxTokens: 100
      });
      providerConnectivity = probe?.ok ? "connected" : probe?.reason || "connection_failed";
      providerHttpStatus = typeof probe?.status === "number" ? probe.status : null;
    }
  } else if (testProvider) {
    providerConnectivity = "not_ready";
  }

  // Keep legacy response fields for existing diagnostics consumers, but never
  // make a second billable request to a provider-native endpoint.
  return {
    providerConnectivity,
    providerHttpStatus,
    nativeProviderConnectivity: "not_tested",
    nativeProviderHttpStatus: null
  };
}
