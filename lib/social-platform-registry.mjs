export const SOCIAL_PLATFORM_REGISTRY = [
  { id: "instagram", name: "Instagram", authMode: "meta_instagram_login", env: ["SOCIAL_META_APP_ID", "SOCIAL_META_APP_SECRET", "SOCIAL_META_GRAPH_VERSION"], callback: "/api/social/callback/instagram", note: "Meta app with Instagram Login; professional-account permissions vary by approved scopes." },
  { id: "facebook", name: "Facebook", authMode: "meta_facebook_login", env: ["SOCIAL_META_APP_ID", "SOCIAL_META_APP_SECRET", "SOCIAL_META_GRAPH_VERSION"], callback: "/api/social/callback/facebook", note: "Meta app; Page access requires separate approved permissions and Page selection." },
  { id: "youtube", name: "YouTube", authMode: "google_oauth", env: ["SOCIAL_GOOGLE_CLIENT_ID", "SOCIAL_GOOGLE_CLIENT_SECRET"], callback: "/api/social/callback/youtube", note: "Google OAuth; channel selection and YouTube API quota/review requirements apply." },
  { id: "discord", name: "Discord", authMode: "discord_oauth2", env: ["SOCIAL_DISCORD_CLIENT_ID", "SOCIAL_DISCORD_CLIENT_SECRET"], callback: "/api/social/callback/discord", note: "OAuth2 identity scopes differ from bot installation and guild membership permissions." },
  { id: "x", name: "X", authMode: "oauth2_pkce", env: ["SOCIAL_X_CLIENT_ID", "SOCIAL_X_CLIENT_SECRET"], callback: "/api/social/callback/x", note: "OAuth 2.0 authorization code with PKCE; API access and pricing depend on X plan." },
  { id: "tiktok", name: "TikTok", authMode: "tiktok_login_kit", env: ["SOCIAL_TIKTOK_CLIENT_KEY", "SOCIAL_TIKTOK_CLIENT_SECRET"], callback: "/api/social/callback/tiktok", note: "Login Kit; extra scopes and Content Posting capabilities require TikTok approval." },
  { id: "linkedin", name: "LinkedIn", authMode: "linkedin_3legged_oauth", env: ["SOCIAL_LINKEDIN_CLIENT_ID", "SOCIAL_LINKEDIN_CLIENT_SECRET"], callback: "/api/social/callback/linkedin", note: "3-legged OAuth; permissions depend on approved LinkedIn products." },
  { id: "reddit", name: "Reddit", authMode: "reddit_oauth", env: ["SOCIAL_REDDIT_CLIENT_ID", "SOCIAL_REDDIT_CLIENT_SECRET"], callback: "/api/social/callback/reddit", note: "OAuth app registration and current API access policy review required." },
  { id: "pinterest", name: "Pinterest", authMode: "pinterest_oauth", env: ["SOCIAL_PINTEREST_APP_ID", "SOCIAL_PINTEREST_APP_SECRET"], callback: "/api/social/callback/pinterest", note: "OAuth authorization code; app access tier and scopes constrain available features." },
  { id: "telegram", name: "Telegram", authMode: "telegram_bot_or_login", env: ["SOCIAL_TELEGRAM_BOT_TOKEN"], callback: null, note: "Not treated as generic user-account OAuth. Bot installation or Telegram Login must be designed for a specific use case; never collect a user's Telegram password or 2FA code." }
];

export function getSocialProviderReadiness(env = process.env) {
  return SOCIAL_PLATFORM_REGISTRY.map(provider => {
    const configured = provider.env.every(key => typeof env[key] === "string" && env[key].trim().length > 0);
    return {
      id: provider.id,
      name: provider.name,
      authMode: provider.authMode,
      callback: provider.callback,
      configurationStatus: provider.authMode === "telegram_bot_or_login"
        ? (configured ? "bot_credentials_configured_not_connected" : "manual_setup_required")
        : (configured ? "credentials_configured_not_connected" : "credentials_missing"),
      connectionState: "disconnected",
      note: provider.note
    };
  });
}
