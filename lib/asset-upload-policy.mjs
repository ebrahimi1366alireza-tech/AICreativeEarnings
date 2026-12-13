const SIGNATURES = {
  "image/jpeg": bytes => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  "image/png": bytes => bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a])),
  "image/webp": bytes => bytes.length >= 12 && bytes.toString("ascii",0,4) === "RIFF" && bytes.toString("ascii",8,12) === "WEBP",
  "image/gif": bytes => bytes.length >= 6 && ["GIF87a","GIF89a"].includes(bytes.toString("ascii",0,6)),
  "video/mp4": bytes => bytes.length >= 12 && bytes.toString("ascii",4,8) === "ftyp",
  "video/webm": bytes => bytes.length >= 4 && bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3])),
  "audio/mpeg": bytes => bytes.length >= 3 && (bytes.toString("ascii",0,3) === "ID3" || (bytes[0] === 0xff && [0xfa,0xfb,0xf3,0xf2].includes(bytes[1]))),
  "audio/wav": bytes => bytes.length >= 12 && bytes.toString("ascii",0,4) === "RIFF" && bytes.toString("ascii",8,12) === "WAVE",
  "audio/ogg": bytes => bytes.length >= 4 && bytes.toString("ascii",0,4) === "OggS",
  "audio/flac": bytes => bytes.length >= 4 && bytes.toString("ascii",0,4) === "fLaC",
  "application/pdf": bytes => bytes.length >= 5 && bytes.toString("ascii",0,5) === "%PDF-"
};

const TEXT_MIME_TYPES = new Map([
  [".txt", new Set(["text/plain"])],
  [".md", new Set(["text/markdown", "text/plain"])],
  [".markdown", new Set(["text/markdown", "text/plain"])],
  [".csv", new Set(["text/csv", "application/csv", "text/plain"])],
  [".json", new Set(["application/json", "text/json", "text/plain"])]
]);
const MAX_TEXT_ASSET_BYTES = 1_000_000;

export const ALLOWED_ASSET_MIME_TYPES = Object.freeze([...Object.keys(SIGNATURES), ...new Set([...TEXT_MIME_TYPES.values()].flatMap(values => [...values]))]);
export const MAX_ASSET_BYTES = 25 * 1024 * 1024;
const ASSET_TYPES = new Set(["brief","prompt","reference","draft","final","thumbnail","other"]);

export function validateUploadedAsset({ name, type, size, bytes, assetType = "final" }) {
  const filename = String(name || "").replace(/[\\/\\\\\u0000-\u001f\u007f]/g, "_").trim().slice(0, 160);
  const mimeType = String(type || "").toLowerCase().split(";")[0].trim();
  const content = Buffer.from(bytes || []);
  const errors = [];
  if (!filename || filename === "." || filename === "..") errors.push("نام فایل معتبر نیست.");
  if (!ASSET_TYPES.has(assetType)) errors.push("نوع دارایی معتبر نیست.");
  if (!Number.isSafeInteger(size) || size < 1 || size > MAX_ASSET_BYTES || content.length !== size) errors.push("حجم فایل باید بین ۱ بایت و ۲۵ مگابایت باشد.");
  const extension = filename.toLowerCase().match(/\.[a-z0-9]+$/)?.[0] || "";
  const acceptedTextMimeTypes = TEXT_MIME_TYPES.get(extension);
  if (acceptedTextMimeTypes) {
    if (!acceptedTextMimeTypes.has(mimeType)) errors.push("پسوند و نوع MIME فایل متنی با هم مطابقت ندارند.");
    if (content.length > MAX_TEXT_ASSET_BYTES) errors.push("حجم فایل متنی نباید بیشتر از یک مگابایت باشد.");
    if (content.includes(0)) errors.push("فایل متنی نباید حاوی داده باینری باشد.");
    try {
      const decoded = new TextDecoder("utf-8", { fatal: true }).decode(content);
      if (!decoded.trim() || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(decoded)) {
        errors.push("محتوای فایل متنی خالی یا دارای نویسه‌های کنترلی پشتیبانی‌نشده است.");
      }
    } catch {
      errors.push("فایل متنی باید با کدگذاری معتبر UTF-8 ذخیره شده باشد.");
    }
  } else if (!SIGNATURES[mimeType]) errors.push("این نوع فایل پشتیبانی نمی‌شود.");
  else if (!SIGNATURES[mimeType](content)) errors.push("محتوای فایل با نوع اعلام‌شده مطابقت ندارد.");
  return { valid: errors.length === 0, errors, fileName: filename, mimeType, size: content.length, assetType };
}
