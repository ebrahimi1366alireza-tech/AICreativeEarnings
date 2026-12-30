declare const Deno: any;

import { pinnedDenoHttpsFetch } from "../supabase/functions/assistant-jobs-worker/deno-pinned-https-fetch.mjs";

Deno.test({
  name: "Supabase-compatible Deno pinned transport fetches the official OFAC page over verified TLS",
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const response = await pinnedDenoHttpsFetch(
      "https://ofac.treasury.gov/sanctions-programs-and-country-information",
      { method: "GET" }
    );
    if (response.status !== 200) {
      throw new Error("Official OFAC page returned HTTP " + response.status);
    }
    const contentType = response.headers.get("content-type") || "";
    if (!/^text\/html(?:;|$)/i.test(contentType)) {
      throw new Error("Official OFAC page returned an unsupported content type");
    }
    const body = await response.text();
    if (body.length < 100 || !/sanctions/i.test(body)) {
      throw new Error("Official OFAC response did not contain expected public page content");
    }
  }
});
