/** Join existing task text and securely extracted attachment text using real line breaks. */
export function combineTaskSourceText(existingText, extractedText) {
  return [existingText, extractedText]
    .filter(value => typeof value === "string" && value.trim())
    .join("\n\n");
}
