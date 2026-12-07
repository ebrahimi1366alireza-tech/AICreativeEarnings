export function getSocialOAuthBaseUrl(env = process.env) {
  const raw = env.SOCIAL_OAUTH_BASE_URL;
  if (typeof raw !== "string" || !raw.trim()) throw new Error("SOCIAL_OAUTH_BASE_URL is not configured");
  const url = new URL(raw);
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if ((!local && url.protocol !== "https:") || (local && !["http:", "https:"].includes(url.protocol)) ||
      url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("SOCIAL_OAUTH_BASE_URL must be a trusted HTTPS origin");
  }
  return url.origin;
}

const definitions = {
  instagram: {
    clientIdEnv: "SOCIAL_INSTAGRAM_APP_ID", secretEnv: "SOCIAL_INSTAGRAM_APP_SECRET",
    scopes: ["instagram_business_basic"], pkce: false,
    authorizationUrl: "https://www.instagram.com/oauth/authorize",
    tokenUrl: "https://api.instagram.com/oauth/access_token",
    profileUrl: "https://graph.instagram.com/me?fields=user_id,username"
  },
  facebook: {
    clientIdEnv: "SOCIAL_META_APP_ID", secretEnv: "SOCIAL_META_APP_SECRET",
    scopes: ["public_profile", "email"], pkce: false,
    authorizationUrl: null, tokenUrl: null,
    profileUrl: "https://graph.facebook.com/me?fields=id,name"
  },
  youtube: {
    clientIdEnv: "SOCIAL_GOOGLE_CLIENT_ID", secretEnv: "SOCIAL_GOOGLE_CLIENT_SECRET",
    scopes: ["openid", "email", "profile", "https://www.googleapis.com/auth/youtube.readonly"], pkce: true,
    authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    profileUrl: "https://openidconnect.googleapis.com/v1/userinfo"
  },
  discord: {
    clientIdEnv: "SOCIAL_DISCORD_CLIENT_ID", secretEnv: "SOCIAL_DISCORD_CLIENT_SECRET",
    scopes: ["identify", "email"], pkce: false,
    authorizationUrl: "https://discord.com/oauth2/authorize",
    tokenUrl: "https://discord.com/api/oauth2/token",
    profileUrl: "https://discord.com/api/users/@me"
  },
  x: {
    clientIdEnv: "SOCIAL_X_CLIENT_ID", secretEnv: "SOCIAL_X_CLIENT_SECRET",
    scopes: ["users.read", "tweet.read", "offline.access"], pkce: true,
    authorizationUrl: "https://twitter.com/i/oauth2/authorize",
    tokenUrl: "https://api.x.com/2/oauth2/token",
    profileUrl: "https://api.x.com/2/users/me?user.fields=id,name,username"
  },
  tiktok: {
    clientIdEnv: "SOCIAL_TIKTOK_CLIENT_KEY", secretEnv: "SOCIAL_TIKTOK_CLIENT_SECRET",
    scopes: ["user.info.basic"], pkce: true,
    authorizationUrl: "https://www.tiktok.com/v2/auth/authorize/",
    tokenUrl: "https://open.tiktokapis.com/v2/oauth/token/",
    profileUrl: "https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,username"
  },
  linkedin: {
    clientIdEnv: "SOCIAL_LINKEDIN_CLIENT_ID", secretEnv: "SOCIAL_LINKEDIN_CLIENT_SECRET",
    scopes: ["openid", "profile", "email"], pkce: true,
    authorizationUrl: "https://www.linkedin.com/oauth/v2/authorization",
    tokenUrl: "https://www.linkedin.com/oauth/v2/accessToken",
    profileUrl: "https://api.linkedin.com/v2/userinfo"
  },
  reddit: {
    clientIdEnv: "SOCIAL_REDDIT_CLIENT_ID", secretEnv: "SOCIAL_REDDIT_CLIENT_SECRET",
    scopes: ["identity"], pkce: false,
    authorizationUrl: "https://www.reddit.com/api/v1/authorize",
    tokenUrl: "https://www.reddit.com/api/v1/access_token",
    profileUrl: "https://oauth.reddit.com/api/v1/me"
  },
  pinterest: {
    clientIdEnv: "SOCIAL_PINTEREST_APP_ID", secretEnv: "SOCIAL_PINTEREST_APP_SECRET",
    scopes: ["user_accounts:read"], pkce: false,
    authorizationUrl: "https://www.pinterest.com/oauth/",
    tokenUrl: "https://api.pinterest.com/v5/oauth/token",
    profileUrl: "https://api.pinterest.com/v5/user_account"
  }
};

const PKCE_PROVIDERS = new Set(["youtube", "x"]);

export function getSocialOAuthProvider(provider, env = process.env) {
  const definition = definitions[provider];
  if (!definition) return null;
  const clientId = env[definition.clientIdEnv];
  const clientSecret = env[definition.secretEnv];
  if (!clientId || !clientSecret) return null;
  if ((provider === "instagram" || provider === "facebook") && !/^v\d+\.\d+$/.test(env.SOCIAL_META_GRAPH_VERSION || "")) return null;
  return {
    ...definition,
    provider,
    clientId,
    clientSecret,
    pkce: PKCE_PROVIDERS.has(provider),
    graphVersion: env.SOCIAL_META_GRAPH_VERSION || null,
    authorizationUrl: provider === "facebook"
      ? `https://www.facebook.com/${env.SOCIAL_META_GRAPH_VERSION}/dialog/oauth`
      : definition.authorizationUrl,
    tokenUrl: provider === "facebook"
      ? `https://graph.facebook.com/${env.SOCIAL_META_GRAPH_VERSION}/oauth/access_token`
      : definition.tokenUrl,
    profileUrl: provider === "facebook"
      ? `https://graph.facebook.com/${env.SOCIAL_META_GRAPH_VERSION}/me?fields=id,name`
      : definition.profileUrl
  };
}

export function buildSocialAuthorizationUrl({ providerConfig, redirectUri, state, pkce }) {
  const { provider, clientId, scopes, authorizationUrl } = providerConfig;
  const url = new URL(authorizationUrl);
  url.searchParams.set(provider === "tiktok" ? "client_key" : "client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", scopes.join(provider === "tiktok" ? "," : " "));
  url.searchParams.set("state", state);
  if (provider === "reddit") url.searchParams.set("duration", "permanent");
  if (provider === "youtube") {
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("include_granted_scopes", "true");
    url.searchParams.set("prompt", "consent");
  }
  if (providerConfig.pkce) {
    if (!pkce?.challenge) throw new Error("PKCE challenge is required for this provider");
    url.searchParams.set("code_challenge", pkce.challenge);
    url.searchParams.set("code_challenge_method", "S256");
  }
  return url.toString();
}

async function readJson(response, label) {
  const data = await response.json().catch(() => null);
  if (!response.ok || !data || (data.error && data.error.code !== "ok") || data.error_description) {
    throw new Error(`${label} failed (${response.status})`);
  }
  return data;
}

export async function exchangeSocialAuthorizationCode({ providerConfig, code, redirectUri, pkceVerifier }) {
  const { provider, clientId, clientSecret, tokenUrl } = providerConfig;
  if (!code || !redirectUri) throw new Error("Missing OAuth callback parameters");
  if (providerConfig.pkce && !pkceVerifier) throw new Error("Missing stored PKCE verifier");

  if (provider === "facebook") {
    const url = new URL(tokenUrl);
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("client_secret", clientSecret);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("code", code);
    return readJson(await fetch(url, { cache: "no-store" }), "OAuth token exchange");
  }

  const form = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri
  });
  if (provider === "tiktok") {
    form.set("client_key", clientId);
    form.set("client_secret", clientSecret);
  } else {
    form.set("client_id", clientId);
    form.set("client_secret", clientSecret);
  }
  if (providerConfig.pkce) form.set("code_verifier", pkceVerifier);

  if (provider === "instagram") {
    form.set("grant_type", "authorization_code");
    form.set("client_id", clientId);
    form.set("client_secret", clientSecret);
  }

  const headers = { "Content-Type": "application/x-www-form-urlencoded" };
  if (provider === "reddit" || provider === "pinterest" || provider === "x") {
    headers.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
    form.delete("client_id");
    form.delete("client_secret");
    if (provider === "reddit") headers["User-Agent"] = "AICreativeEarnings/1.0 (OAuth connection)";
  }
  return readJson(await fetch(tokenUrl, {
    method: "POST",
    headers,
    body: form.toString(),
    cache: "no-store"
  }), "OAuth token exchange");
}

export async function fetchSocialProviderProfile({ providerConfig, accessToken, grantedScopes }) {
  const { provider, profileUrl } = providerConfig;
  const headers = { Authorization: `Bearer ${accessToken}` };
  if (provider === "reddit") headers["User-Agent"] = "AICreativeEarnings/1.0 (OAuth connection)";
  let url = profileUrl;
  if (provider === "instagram" || provider === "facebook") {
    const target = new URL(profileUrl);
    target.searchParams.set("access_token", accessToken);
    url = target.toString();
    delete headers.Authorization;
  }
  const data = await readJson(await fetch(url, { headers, cache: "no-store" }), "Provider profile lookup");
  const profile = provider === "x" ? data.data : provider === "tiktok" ? data.data?.user : data;
  const id = profile?.sub || profile?.user_id || profile?.open_id || profile?.id || (provider === "pinterest" ? profile?.username : undefined);
  if (!id) throw new Error("Provider profile did not return a stable account identifier");
  const label = profile.username || profile.name || profile.display_name || profile.email || String(id);
  const scopes = typeof grantedScopes === "string"
    ? grantedScopes.split(/[ ,]+/).filter(Boolean)
    : Array.isArray(grantedScopes) ? grantedScopes
    : typeof data.scope === "string" ? data.scope.split(/[ ,]+/).filter(Boolean)
    : Array.isArray(data.scope) ? data.scope : providerConfig.scopes;
  return { id: String(id), label: String(label).slice(0, 200), scopes };
}


export async function refreshSocialAccessToken({ providerConfig, refreshToken, accessToken }) {
  if (!providerConfig || !providerConfig.provider) throw new Error("Provider configuration is required");
  const { provider, clientId, clientSecret, tokenUrl } = providerConfig;
  if (provider === "instagram") {
    if (!accessToken) throw new Error("Instagram refresh requires the current access token");
    const url = new URL("https://graph.instagram.com/refresh_access_token");
    url.searchParams.set("grant_type", "ig_refresh_token");
    url.searchParams.set("access_token", accessToken);
    return readJson(await fetch(url, { cache: "no-store" }), "Instagram token refresh");
  }
  if (provider === "facebook") {
    if (!accessToken) throw new Error("Facebook token exchange requires the current access token");
    const url = new URL(tokenUrl);
    url.searchParams.set("grant_type", "fb_exchange_token");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("client_secret", clientSecret);
    url.searchParams.set("fb_exchange_token", accessToken);
    return readJson(await fetch(url, { cache: "no-store" }), "Facebook token exchange");
  }
  if (!refreshToken) throw new Error("Provider did not issue a refresh token");
  const form = new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken });
  const headers = { "Content-Type": "application/x-www-form-urlencoded" };
  if (provider === "tiktok") {
    form.set("client_key", clientId);
    form.set("client_secret", clientSecret);
  } else if (provider === "reddit" || provider === "pinterest" || provider === "x") {
    headers.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
    if (provider === "reddit") headers["User-Agent"] = "AICreativeEarnings/1.0 (OAuth connection)";
  } else {
    form.set("client_id", clientId);
    form.set("client_secret", clientSecret);
  }
  return readJson(await fetch(tokenUrl, {
    method: "POST", headers, body: form.toString(), cache: "no-store"
  }), "OAuth token refresh");
}


export async function revokeSocialAccessToken({ providerConfig, accessToken }) {
  if (!providerConfig || typeof accessToken !== "string" || !accessToken) {
    throw new Error("Provider configuration and access token are required");
  }
  const { provider, clientId, clientSecret } = providerConfig;
  if (provider === "youtube") {
    const form = new URLSearchParams({ token: accessToken });
    const response = await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      cache: "no-store"
    });
    if (!response.ok) throw new Error(`Google token revocation failed (${response.status})`);
    return { revoked: true, provider };
  }
  if (provider === "tiktok") {
    const form = new URLSearchParams({
      client_key: clientId,
      client_secret: clientSecret,
      token: accessToken
    });
    const response = await fetch("https://open.tiktokapis.com/v2/oauth/revoke/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "Cache-Control": "no-cache" },
      body: form.toString(),
      cache: "no-store"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || (data && data.error && data.error.code && data.error.code !== "ok")) {
      throw new Error(`TikTok token revocation failed (${response.status})`);
    }
    return { revoked: true, provider };
  }
  return { revoked: false, provider, reason: "provider_revocation_not_supported" };
}
