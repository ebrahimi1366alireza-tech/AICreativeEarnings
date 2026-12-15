export async function runProviderDiagnosticProbe({ testProvider = false, providerReady = false, modelClient } = {}) {
  let providerConnectivity = "not_tested";
  let providerHttpStatus = null;

  if (testProvider && providerReady) {
    if (!modelClient || typeof modelClient.verifyConnection !== "function") {
      providerConnectivity = "verification_unavailable";
    } else {
      const probe = await modelClient.verifyConnection();
      providerConnectivity = probe?.ok ? "connected" : probe?.reason || "connection_failed";
      providerHttpStatus = typeof probe?.status === "number" ? probe.status : null;
    }
  } else if (testProvider) {
    providerConnectivity = "not_ready";
  }

  // This is a read-only model-catalog request. It does not submit a prompt
  // or consume generation tokens/credits.
  return {
    providerConnectivity,
    providerHttpStatus,
    nativeProviderConnectivity: "not_tested",
    nativeProviderHttpStatus: null
  };
}
