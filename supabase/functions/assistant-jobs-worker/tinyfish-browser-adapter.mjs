/**
 * TinyFish Browser/Agent is deliberately disabled for this project.
 * TinySearch/TinyFetch remain available through the separate research adapter.
 * Do not add an environment-variable override: the user policy is free Search/Fetch only.
 */
export function createTinyFishBrowserClient() {
  return {
    status: "disabled_by_policy",
    configured: false,
    async runReadOnly() {
      return {
        ok: false,
        status: "disabled_by_policy",
        reason: "tinyfish_browser_disabled_by_user_policy"
      };
    }
  };
}
