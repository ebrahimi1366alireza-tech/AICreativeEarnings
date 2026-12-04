import type { CapacitorConfig } from "@capacitor/cli";

const serverUrl = process.env.CAPACITOR_SERVER_URL || "https://ai-creative-earnings.vercel.app";
const serverHost = new URL(serverUrl).hostname;

const config: CapacitorConfig = {
  appId: "com.aicreativeearnings.app",
  appName: "AI Creative Earnings",
  webDir: "www",
  server: {
    url: serverUrl,
    cleartext: false,
    allowNavigation: [serverHost]
  }
};

export default config;
