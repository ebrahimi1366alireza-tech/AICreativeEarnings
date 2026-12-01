import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.aicreativeearnings.app",
  appName: "AI Creative Earnings",
  webDir: "www",
  server: {
    url: "https://ai-creative-earnings.vercel.app",
    cleartext: false,
    allowNavigation: ["ai-creative-earnings.vercel.app"]
  }
};

export default config;
