// Reuse the existing opt-in workflow to exercise real synthetic task execution.
// The imported smoke test is Free-Tier-only, paces requests, uses mocked persistence, and never touches production data.
import "./live-task-execution-smoke.mjs";
