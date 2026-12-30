declare const Deno: any;
declare const EdgeRuntime: any;

Deno.serve(async (request: Request) => {
  if (new URL(request.url).pathname === "/_internal/health") {
    return Response.json({ status: "ok" });
  }
  const worker = await EdgeRuntime.userWorkers.create({
    servicePath: "/workspace/tests/edge-runtime-smoke/function",
    memoryLimitMb: 150,
    workerTimeoutMs: 45_000,
    noModuleCache: true,
    envVars: [],
    forceCreate: true,
    cpuTimeSoftLimitMs: 10_000,
    cpuTimeHardLimitMs: 20_000,
    context: { useReadSyncFileAPI: true }
  });
  return await worker.fetch(request);
});
