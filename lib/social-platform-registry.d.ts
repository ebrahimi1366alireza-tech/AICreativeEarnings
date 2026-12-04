export type SocialProviderReadiness = {
  id: string;
  name: string;
  authMode: string;
  callback: string | null;
  callbackUrl: string | null;
  developerPortal?: string;
  requiredEnv: string[];
  configurationStatus:
    | "server_setup_incomplete"
    | "credentials_missing"
    | "credentials_configured_not_connected"
    | "manual_setup_required"
    | "bot_credentials_configured_not_connected";
  connectionState: "disconnected" | "connected" | "reauthorization_required" | "revoked" | "error";
  note: string;
};

export const SOCIAL_PLATFORM_REGISTRY: ReadonlyArray<{
  id: string;
  name: string;
  authMode: string;
  env: readonly string[];
  callback: string | null;
  developerPortal?: string;
  note: string;
}>;

export function getSocialProviderReadiness(env?: Record<string, string | undefined>): SocialProviderReadiness[];
