const SCOPE_LOCKS = new Map();
const ACTIVE_INTERACTIVE_SCOPES = new Set();
const PENDING_WORKER_CHECKPOINT_SCOPES = new Set();

export async function withBrowserSessionScopeLock(key, operation) {
  const previous = SCOPE_LOCKS.get(key) || Promise.resolve();
  let release;
  const current = new Promise(resolveRelease => { release = resolveRelease; });
  SCOPE_LOCKS.set(key, current);
  await previous;
  try { return await operation(); }
  finally {
    release();
    if (SCOPE_LOCKS.get(key) === current) SCOPE_LOCKS.delete(key);
  }
}

export function markInteractiveBrowserScopeActive(key) {
  ACTIVE_INTERACTIVE_SCOPES.add(key);
}

export function clearInteractiveBrowserScopeActive(key) {
  ACTIVE_INTERACTIVE_SCOPES.delete(key);
}

export function isInteractiveBrowserScopeActive(key) {
  return ACTIVE_INTERACTIVE_SCOPES.has(key);
}

export function markWorkerSessionCheckpointPending(key) {
  PENDING_WORKER_CHECKPOINT_SCOPES.add(key);
}

export function clearWorkerSessionCheckpointPending(key) {
  PENDING_WORKER_CHECKPOINT_SCOPES.delete(key);
}

export function isWorkerSessionCheckpointPending(key) {
  return PENDING_WORKER_CHECKPOINT_SCOPES.has(key);
}
