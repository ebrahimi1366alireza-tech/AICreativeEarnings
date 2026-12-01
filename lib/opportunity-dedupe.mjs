function taskmarketKey(item) {
  if (!item || typeof item !== "object" || typeof item.platform !== "string" ||
      !item.platform.toLowerCase().startsWith("taskmarket") ||
      typeof item.proofUrl !== "string" || !item.proofUrl.trim()) return null;
  try {
    const url = new URL(item.proofUrl);
    if (url.protocol !== "https:" || url.hostname.toLowerCase() !== "taskmarket.dev" ||
        !url.pathname.toLowerCase().startsWith("/tasks/")) return null;
    return "taskmarket:" + url.pathname.replace(/\/+$/, "").toLowerCase();
  } catch {
    return null;
  }
}

export function dedupeTaskmarketOpportunities(items) {
  if (!Array.isArray(items)) return [];
  const seen = new Set();
  return items.filter(item => {
    const key = taskmarketKey(item);
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function addOpportunityWithoutTaskmarketDuplicate(current, incoming) {
  const existing = dedupeTaskmarketOpportunities(current);
  const key = taskmarketKey(incoming);
  if (key && existing.some(item => taskmarketKey(item) === key)) return existing;
  return dedupeTaskmarketOpportunities([incoming, ...existing]);
}
