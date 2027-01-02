export function isAllowedBrowserUrl(value, allowedHosts) {
  let url;
  try {
    url = value instanceof URL ? value : new URL(String(value));
  } catch {
    return false;
  }
  const hostAllowed = allowedHosts instanceof Set
    ? allowedHosts.has(url.hostname.toLowerCase())
    : allowedHosts.includes(url.hostname.toLowerCase());
  return url.protocol === "https:" &&
    (!url.port || url.port === "443") &&
    !url.username && !url.password &&
    hostAllowed;
}
