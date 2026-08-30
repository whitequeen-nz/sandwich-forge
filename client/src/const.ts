export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

// Generate login URL — only used for Manus OAuth mode.
// In JWT mode (AUTH_DRIVER=jwt), AuthGate renders a password form instead.
export const getLoginUrl = (returnPath: string = "/") => {
  const oauthPortalUrl = import.meta.env.VITE_OAUTH_PORTAL_URL;
  const appId = import.meta.env.VITE_APP_ID;

  // Guard: if Manus env vars aren't set, return a dummy URL.
  // AuthGate should check AUTH_DRIVER and not call this in JWT mode.
  if (!oauthPortalUrl || !appId) {
    return "/api/auth/login"; // fallback — JWT login is handled by the form
  }

  const redirectUri = `${window.location.origin}/api/oauth/callback`;
  const statePayload = JSON.stringify({
    origin: window.location.origin,
    returnPath,
  });
  const state = btoa(statePayload);

  const url = new URL(`${oauthPortalUrl}/app-auth`);
  url.searchParams.set("appId", appId);
  url.searchParams.set("redirectUri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("type", "signIn");

  return url.toString();
};

// True when running in JWT self-hosted mode (no Manus OAuth env vars).
export const isJwtMode = () =>
  !import.meta.env.VITE_OAUTH_PORTAL_URL || !import.meta.env.VITE_APP_ID;
