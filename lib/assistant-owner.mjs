export function isAssistantOwner(user, ownerEmail = process.env.JOB_INTELLIGENCE_OWNER_EMAIL) {
  const configuredOwner = typeof ownerEmail === "string" ? ownerEmail.trim().toLowerCase() : "";
  const authenticatedEmail = typeof user?.email === "string" ? user.email.trim().toLowerCase() : "";
  return Boolean(configuredOwner && authenticatedEmail && authenticatedEmail === configuredOwner);
}
