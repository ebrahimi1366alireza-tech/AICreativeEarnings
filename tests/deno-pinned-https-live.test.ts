declare const Deno: any;

import { pinnedDenoHttpsFetch } from "../supabase/functions/assistant-jobs-worker/deno-pinned-https-fetch.mjs";
import { fetchOfficialEvidence } from "../supabase/functions/assistant-jobs-worker/official-evidence-fetcher.mjs";

Deno.test({
  name: "Supabase-compatible Deno pinned transport retrieves official OFAC evidence over verified TLS",
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const url = "https://ofac.treasury.gov/sanctions-programs-and-country-information";
    const result = await fetchOfficialEvidence({
      sourceUrl: url,
      evidenceByField: { sanctions: url }
    }, {
      fetchImpl: pinnedDenoHttpsFetch,
      allowedRootHosts: new Set(["ofac.treasury.gov"])
    });
    if (result.status !== "completed") {
      throw new Error("Official OFAC evidence retrieval returned " + result.status);
    }
    if (result.sources.length !== 1 || result.sources[0].fetchStatus !== "fetched") {
      throw new Error("Official OFAC evidence was not retrieved successfully");
    }
    if (!/sanctions/i.test(result.sources[0].content) || result.sources[0].content.length < 100) {
      throw new Error("Official OFAC response did not contain expected public page content");
    }
  }
});
