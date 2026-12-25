// scr/config.js — single source of truth for the API base URL.
//
// Resolution order:
//   1. EXPO_PUBLIC_API_URL (set in .env locally, or in the eas.json profile
//      env for APK/AAB builds). Always set this for native builds.
//   2. Web with no env set: the page's own origin. This is the one-service
//      deploy (backend/server.js serves both the website and /api/), so the
//      production web build needs no API URL baked in at all.
//   3. Native fallback for local development: http://localhost:8000
//      (Android emulator: use http://10.0.2.2:8000 via .env instead;
//       physical phone: use http://<your-computer-LAN-IP>:8000 via .env.)
const envUrl = process.env.EXPO_PUBLIC_API_URL;

const webOrigin =
  typeof window !== "undefined" &&
  window.location &&
  /^https?:$/.test(window.location.protocol)
    ? window.location.origin
    : null;

export const BASE_URL = (
  envUrl && envUrl.trim() ? envUrl.trim() : webOrigin || "http://localhost:8000"
).replace(/\/$/, "");

export const API_URL = BASE_URL;
export const getBaseURL = () => BASE_URL;
export default BASE_URL;
