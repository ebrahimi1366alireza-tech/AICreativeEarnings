const DIGITAL_PROFESSION = "AI-assisted Digital Content & Research";
const DIGITAL_BIO = "Focused on AI-assisted content creation, research, translation support, and structured digital task execution. Work samples and task outputs are reviewed before submission.";
const CULINARY_PROFILE_TEXT = /\b(?:executive\s+chef|head\s+chef|chef|cook(?:ing)?|culinary|kitchen\s+staff)\b|سرآشپز|آشپزخانه|آشپزی|آشپز/iu;

/**
 * Keep the CreativeOps work profile separate from a real-world culinary job profile.
 * Preserve identity/contact fields, but replace culinary role claims and years with
 * an accurate digital-task profile that does not invent experience.
 */
export function separateCreativeWorkProfile(profile) {
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) return profile;
  const profileText = [profile.profession, profile.bio].filter(value => typeof value === "string").join(" ");
  if (!CULINARY_PROFILE_TEXT.test(profileText)) return profile;
  return {
    ...profile,
    profession: DIGITAL_PROFESSION,
    experienceYears: "",
    bio: DIGITAL_BIO
  };
}
