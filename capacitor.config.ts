import type { CapacitorConfig } from "@capacitor/cli";

const appServerUrl = process.env.CAPACITOR_SERVER_URL || "https://ai-creative-earnings.vercel.app";
const appServerHost = new URL(appServerUrl).hostname;

const config: CapacitorConfig = {
  appId: "com.aicreativeearnings.app",
  appName: "AI Creative Earnings",
  webDir: "www",
  server: {
    url: appServerUrl,
    cleartext: false,
    allowNavigation: [appServerHost],
    errorPath: "offline.html"
  }
};

export default config;
