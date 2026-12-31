export function isValidCreativeEncryptionKey(raw) {
  if (typeof raw !== "string" || !raw.trim()) return false;
  const value = raw.trim();
  if (/^[0-9a-f]{64}$/i.test(value)) return true;
  const decoded = Buffer.from(value, "base64");
  return decoded.length === 32 && decoded.toString("base64").replace(/=+$/, "") === value.replace(/=+$/, "");
}
