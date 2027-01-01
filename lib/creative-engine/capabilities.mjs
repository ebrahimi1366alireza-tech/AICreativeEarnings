export const CREATIVE_CAPABILITIES = Object.freeze({
  text: Object.freeze({ id: "text", label: "تولید متن", runtime: "ollama", status: "implemented_local_adapter" }),
  translation: Object.freeze({ id: "translation", label: "ترجمه و بومی‌سازی", runtime: "ollama", status: "implemented_local_adapter" }),
  image: Object.freeze({ id: "image", label: "تولید تصویر و طراحی", runtime: "comfyui", status: "local_adapter_requires_config" }),
  video: Object.freeze({ id: "video", label: "تولید ویدئو", runtime: "comfyui", status: "local_adapter_requires_config" }),
  audio: Object.freeze({ id: "audio", label: "تولید صدا و گفتار", runtime: "comfyui", status: "local_adapter_requires_config" }),
  quality: Object.freeze({ id: "quality", label: "کنترل کیفیت", runtime: "deterministic", status: "implemented_rules" })
});

export function getCreativeCapability(id) {
  return CREATIVE_CAPABILITIES[String(id || "").trim()] || null;
}

export function listCreativeCapabilities() {
  return Object.values(CREATIVE_CAPABILITIES).map((item) => ({ ...item }));
}
