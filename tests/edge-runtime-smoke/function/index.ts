declare const Deno: any;

import { pinnedDenoHttpsFetch } from "../../../supabase/functions/assistant-jobs-worker/deno-pinned-https-fetch.mjs";

Deno.serve(async () => {
  const response = await pinnedDenoHttpsFetch(
    "https://ofac.treasury.gov/sanctions-programs-and-country-information",
    { method: "GET" }
  );
  const contentType = response.headers.get("content-type") || "";
  const body = await response.text();
  return Response.json({
    status: response.status,
    contentType,
    bodyLength: body.length,
    containsSanctions: /sanctions/i.test(body)
  });
});
