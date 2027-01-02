import { runProviderDiagnosticProbe } from "./provider-diagnostic-probe.mjs";
import { resolveAssistantUsagePolicy } from "./assistant-usage-policy.mjs";

const configured = (value) => typeof value === "string" && value.trim().length > 0;

export async function buildAssistantWorkerDiagnostics({
  env,
  modelClient,
  imageExecutor,
  ergoModelClient,
  tinyFishResearchClient,
  tinyFishBrowserClient,
  selfHostedBrowserClient,
  requestBody = {}
} = {}) {
  const read = (name, fallback = "") => env?.get?.(name) || fallback;

  const usagePolicy = resolveAssistantUsagePolicy(env);
  const enabledConfigured = read("AI_ASSISTANTS_ENABLED") === "true";
  const apiKeyConfigured = configured(read("AI_MODEL_API_KEY") || read("AI_ASSISTANT_API_KEY"));
  const modelConfigured = configured(read("AI_MODEL_NAME") || read("AI_ASSISTANT_MODEL"));
  const baseUrlConfigured = configured(read("AI_MODEL_BASE_URL") || read("AI_ASSISTANT_BASE_URL"));
  const providerReady = enabledConfigured && usagePolicy.textModel.authorized && apiKeyConfigured && modelConfigured &&
    baseUrlConfigured && modelClient?.status === "ready";

  const imageEnabledConfigured = read("AI_IMAGE_GENERATION_ENABLED") === "true";
  const imageApiKeyConfigured = configured(read("AI_IMAGE_MODEL_API_KEY") || read("AI_MODEL_API_KEY"));
  const imageModelConfigured = configured(read("AI_IMAGE_MODEL_NAME", "gemini-3.1-flash-image"));
  const imageProviderReady = imageEnabledConfigured && usagePolicy.imageModel.authorized && imageApiKeyConfigured &&
    imageModelConfigured && imageExecutor?.status === "ready";
  let imageProviderConnectivity = "not_tested";
  let imageProviderHttpStatus = null;
  if (requestBody.testImageProvider === true && imageProviderReady) {
    const probe = typeof imageExecutor?.verifyConnection === "function"
      ? await imageExecutor.verifyConnection()
      : { ok: false, reason: "verification_unavailable" };
    imageProviderConnectivity = probe?.ok ? "model_metadata_available" : probe?.reason || "model_metadata_unavailable";
    imageProviderHttpStatus = typeof probe?.status === "number" ? probe.status : null;
  } else if (requestBody.testImageProvider === true) {
    imageProviderConnectivity = "not_ready";
  }

  const ergoEnabledConfigured = read("ERGO_ASSISTANT_ENABLED") === "true";
  const ergoApiKeyConfigured = configured(read("ERGO_MODEL_API_KEY"));
  const ergoProviderReady = ergoEnabledConfigured && usagePolicy.ergoModel.authorized && ergoApiKeyConfigured &&
    ergoModelClient?.status === "ready";

  let ergoConnectivity = "not_tested";
  let ergoHttpStatus = null;
  if (requestBody.testErgo === true && ergoProviderReady) {
    const probe = await ergoModelClient.complete({
      system: "Reply with exactly OK. This is an isolated connectivity check. Do not include any other text.",
      user: "Connectivity check. Reply with exactly OK.",
      maxTokens: 100
    });
    ergoConnectivity = probe?.ok ? "connected" : probe?.reason || "connection_failed";
    ergoHttpStatus = typeof probe?.status === "number" ? probe.status : null;
  } else if (requestBody.testErgo === true) {
    ergoConnectivity = "not_ready";
  }

  let tinyFishResearchConnectivity = "not_tested";
  let tinyFishResearchTestStatus = "not_tested";
  let tinyFishResearchSourceCount = 0;
  let tinyFishResearchFetchedSourceCount = 0;
  let tinyFishResearchFetchFailedCount = 0;
  let tinyFishResearchSnippetOnlyCount = 0;
  let tinyFishResearchContextChars = 0;
  if (requestBody.testTinyFish === true) {
    if (tinyFishResearchClient?.status === "ready" && typeof tinyFishResearchClient.searchAndFetch === "function") {
      try {
        const probe = await tinyFishResearchClient.searchAndFetch(
          "TinyFish Search API documentation",
          { location: "US", language: "en" }
        );
        tinyFishResearchConnectivity = probe?.ok === true ? "connected" : probe?.status || "connection_failed";
        tinyFishResearchTestStatus = probe?.status || "unknown";
        tinyFishResearchSourceCount = Array.isArray(probe?.sources) ? probe.sources.length : 0;
        tinyFishResearchFetchedSourceCount = probe?.sources?.filter((source) => source?.fetchStatus === "fetched").length || 0;
        tinyFishResearchFetchFailedCount = probe?.sources?.filter((source) => source?.fetchStatus === "fetch_failed").length || 0;
        tinyFishResearchSnippetOnlyCount = probe?.sources?.filter((source) => source?.fetchStatus === "search_snippet_only").length || 0;
        tinyFishResearchContextChars = typeof probe?.context === "string" ? probe.context.length : 0;
      } catch {
        tinyFishResearchConnectivity = "connection_failed";
        tinyFishResearchTestStatus = "request_failed";
      }
    } else {
      tinyFishResearchConnectivity = "not_ready";
      tinyFishResearchTestStatus = "not_ready";
    }
  }

  const providerProbe = await runProviderDiagnosticProbe({
    testProvider: requestBody.testProvider === true,
    providerReady,
    modelClient
  });

  return {
    AI_ASSISTANTS_ENABLED: enabledConfigured,
    modelUsageAuthorized: usagePolicy.textModel.authorized,
    modelFreeTierConfirmed: usagePolicy.textModel.freeTierConfirmed,
    modelPaidUsageApproved: usagePolicy.textModel.paidUsageApproved,
    AI_MODEL_API_KEY: apiKeyConfigured,
    AI_MODEL_NAME: modelConfigured,
    AI_MODEL_BASE_URL: baseUrlConfigured,
    providerReady,
    modelClientStatus: modelClient?.status || "unavailable",
    modelClientReason: modelClient?.reason || null,
    providerConnectivity: providerProbe.providerConnectivity,
    providerHttpStatus: providerProbe.providerHttpStatus,
    nativeProviderConnectivity: providerProbe.nativeProviderConnectivity,
    nativeProviderHttpStatus: providerProbe.nativeProviderHttpStatus,
    AI_IMAGE_GENERATION_ENABLED: imageEnabledConfigured,
    imageUsageAuthorized: usagePolicy.imageModel.authorized,
    imageFreeTierConfirmed: usagePolicy.imageModel.freeTierConfirmed,
    imagePaidUsageApproved: usagePolicy.imageModel.paidUsageApproved,
    AI_IMAGE_MODEL_API_KEY: imageApiKeyConfigured,
    AI_IMAGE_MODEL_NAME: imageModelConfigured,
    imageProviderReady,
    imageProviderStatus: imageExecutor?.status || "unavailable",
    imageProviderConnectivity,
    imageProviderHttpStatus,
    ERGO_ASSISTANT_ENABLED: ergoEnabledConfigured,
    ergoUsageAuthorized: usagePolicy.ergoModel.authorized,
    ergoFreeTierConfirmed: usagePolicy.ergoModel.freeTierConfirmed,
    ergoPaidUsageApproved: usagePolicy.ergoModel.paidUsageApproved,
    ERGO_MODEL_API_KEY: ergoApiKeyConfigured,
    ERGO_MODEL_NAME: read("ERGO_MODEL_NAME", "amazon/ergo-1.0"),
    ERGO_MODEL_BASE_URL: configured(read("ERGO_MODEL_BASE_URL", "https://ai-gateway.vercel.sh/v1")),
    ergoProviderReady,
    ergoModelClientStatus: ergoModelClient?.status || "unavailable",
    ergoConnectivity,
    ergoHttpStatus,
    ergoProviderRestriction: ["bedrock"],
    selfHostedBrowserRelayStatus: selfHostedBrowserClient?.status || "disabled_not_configured",
    selfHostedBrowserRelayConfigured: selfHostedBrowserClient?.configured === true,
    selfHostedBrowserRelayConnectionVerified: selfHostedBrowserClient?.connectionVerified === true,
    selfHostedBrowserRelayReady: selfHostedBrowserClient?.configured === true && selfHostedBrowserClient?.connectionVerified === true,
    tinyFishResearchStatus: tinyFishResearchClient?.status || "not_connected",
    tinyFishBrowserStatus: "disabled_by_policy",
    tinyFishBrowserConfigured: false,
    tinyFishBrowserApiKeyConfigured: configured(read("TINYFISH_API_KEY")),
    tinyFishBrowserEnabled: false,
    tinyFishBrowserHobbyFreeTierConfirmed: false,
    tinyFishProfileReuseEnabled: false,
    tinyFishProfileIdConfigured: false,
    tinyFishBrowserPerJobApprovalRequired: false,
    tinyFishBrowserPolicyDisabled: true,
    tinyFishResearchConfigured: tinyFishResearchClient?.configured === true,
    tinyFishResearchConnectivity,
    tinyFishResearchTestStatus,
    tinyFishResearchSourceCount,
    tinyFishResearchFetchedSourceCount,
    tinyFishResearchFetchFailedCount,
    tinyFishResearchSnippetOnlyCount,
    tinyFishResearchContextChars
  };
}
