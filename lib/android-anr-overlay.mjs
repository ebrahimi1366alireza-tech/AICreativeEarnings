const ANR_MARKERS = ["isn't responding", "is not responding", "application not responding", "close app"];

/**
 * Distinguish an app ANR from the hosted emulator's transient launcher overlay.
 * The UI dialog alone is not enough to identify the affected process.
 */
export function classifyAndroidAnrOverlay({ uiXml = "", logcat = "", packageId = "com.aicreativeearnings.app" } = {}) {
  const labels = String(uiXml).toLowerCase();
  const hasDialog = ANR_MARKERS.some(marker => labels.includes(marker));
  if (!hasDialog) return { status: "clear", anrPackages: [] };

  const anrPackages = [...String(logcat).matchAll(/ANR in ([A-Za-z0-9._]+)/g)].map(match => match[1]);
  if (anrPackages.includes(packageId)) return { status: "app_anr", anrPackages };
  if (anrPackages.length > 0 && anrPackages.every(name => name === "com.android.launcher3") &&
      labels.includes("quickstep")) {
    return { status: "launcher_only", anrPackages };
  }
  return { status: "unknown_anr", anrPackages };
}
