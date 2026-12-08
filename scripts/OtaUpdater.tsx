import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  Modal,
  Platform,
  Pressable,
  View,
  Text,
  StyleSheet,
} from "react-native";
import * as Application from "expo-application";
import * as Updates from "expo-updates";
import * as FileSystem from "expo-file-system/legacy";
import * as IntentLauncher from "expo-intent-launcher";

const VERSION_CHECK_URL = "https://rushikeshdhande.in/music/version.json";

const MIN_GAP_MS = 30_000;

type RemoteVersionInfo = {
  latestVersion: string;
  downloadUrl: string;
  releaseNotes?: string;
};

type Status = "available" | "downloading" | "ready" | "error";

export const getOtaInfo = () => ({
  enabled: Updates.isEnabled,
  channel: Updates.channel,
  runtimeVersion: Updates.runtimeVersion,
  updateId: Updates.updateId,
  isEmbeddedLaunch: Updates.isEmbeddedLaunch,
});

function isNewVersionAvailable(current: string, latest: string) {
  const a = current.split(".").map(Number);
  const b = latest.split(".").map(Number);

  if ([...a, ...b].some((value) => !Number.isInteger(value) || value < 0)) {
    return false;
  }

  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;

    if (y > x) return true;
    if (y < x) return false;
  }

  return false;
}

export async function checkForUpdatesManually() {
  if (__DEV__ || !Updates.isEnabled) {
    console.log("[OTA] Disabled", getOtaInfo());
    return;
  }

  try {
    console.log("[OTA] Checking for updates...");

    const result = await Updates.checkForUpdateAsync();

    console.log("[OTA] Check result:", {
      isAvailable: result.isAvailable,
      channel: Updates.channel,
      runtimeVersion: Updates.runtimeVersion,
      updateId: Updates.updateId,
    });

    if (!result.isAvailable) {
      console.log("[OTA] No new update available.");
      return;
    }

    console.log("[OTA] New update found. Downloading...");

    const downloadResult = await Updates.fetchUpdateAsync();

    console.log("[OTA] Download completed:", downloadResult);

    // No popup and no immediate reload.
    // The downloaded update will apply on the next app launch.
  } catch (error: any) {
    console.log("[OTA] Update check failed:", error?.message ?? error);
  }
}
// ---------------- SILENT OTA (JavaScript changes only) ----------------

// Downloads in the background. No popup: it applies the next time the app starts.
async function fetchOtaSilently() {
  if (!Updates.isEnabled) return;
  try {
    const result = await Updates.checkForUpdateAsync();
    console.log("[OTA CHECK]", {
      isAvailable: result.isAvailable,
      isEnabled: Updates.isEnabled,
      channel: Updates.channel,
      runtimeVersion: Updates.runtimeVersion,
      updateId: Updates.updateId,
    });
    if (result.isAvailable) await Updates.fetchUpdateAsync();
  } catch (error) {
    console.log("[OTA] Update check failed:", error);
  }
}

// ---------------- NEW APK (native changes) ----------------

export default function OtaUpdater() {
  const [update, setUpdate] = useState<RemoteVersionInfo | null>(null);
  const [status, setStatus] = useState<Status>("available");
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("");

  const checking = useRef(false);
  const downloading = useRef(false);
  const lastCheck = useRef(0);
  const apk = useRef<{ version: string; uri: string } | null>(null);

  const checkForNewApk = useCallback(async () => {
    if (Platform.OS !== "android" || downloading.current) return;

    // The version of the installed APK (not the version of an OTA update).
    const current = Application.nativeApplicationVersion;
    if (!current) return;

    const response = await fetch(`${VERSION_CHECK_URL}?t=${Date.now()}`, {
      headers: { "Cache-Control": "no-cache" },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const remote: RemoteVersionInfo = await response.json();
    if (!remote.latestVersion || !remote.downloadUrl) {
      throw new Error("Invalid version.json");
    }

    console.log("[APP VERSION CHECK]", current, "->", remote.latestVersion);

    if (isNewVersionAvailable(current, remote.latestVersion)) {
      setUpdate(remote);
      setStatus(
        apk.current?.version === remote.latestVersion ? "ready" : "available",
      );
    } else {
      setUpdate(null);
    }
  }, []);

  useEffect(() => {
    // Skipped while developing with Metro. Test with a release APK.
    if (__DEV__) return;

    const run = async () => {
      if (checking.current || Date.now() - lastCheck.current < MIN_GAP_MS) {
        return;
      }
      checking.current = true;
      lastCheck.current = Date.now();

      try {
        await checkForNewApk();
      } catch (error) {
        console.log("[APP VERSION CHECK] Failed:", error);
      }
      await fetchOtaSilently();
      checking.current = false;
    };

    void run();

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void run();
    });
    return () => subscription.remove();
  }, [checkForNewApk]);

  const install = async (uri: string) => {
    const contentUri = await FileSystem.getContentUriAsync(uri);
    await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
      data: contentUri,
      type: "application/vnd.android.package-archive",
      flags: 1, // let the installer read the file
    });
  };

  const fail = (error: any) => {
    apk.current = null;
    setMessage(String(error?.message ?? error));
    setStatus("error");
  };

  const downloadAndInstall = async () => {
    if (!update || downloading.current) return;
    downloading.current = true;

    try {
      setProgress(0);
      setStatus("downloading");

      const path = `${FileSystem.cacheDirectory}music-update.apk`;
      await FileSystem.deleteAsync(path, { idempotent: true });

      let shown = -1;
      const result = await FileSystem.createDownloadResumable(
        update.downloadUrl,
        path,
        {},
        ({ totalBytesWritten, totalBytesExpectedToWrite }) => {
          if (totalBytesExpectedToWrite <= 0) return;
          const percent = Math.floor(
            (totalBytesWritten / totalBytesExpectedToWrite) * 100,
          );
          // redraw only when the number changes
          if (percent !== shown) {
            shown = percent;
            setProgress(percent);
          }
        },
      ).downloadAsync();

      if (!result || result.status !== 200) {
        throw new Error("APK download failed");
      }

      apk.current = { version: update.latestVersion, uri: result.uri };
      setStatus("ready");
      await install(result.uri);
    } catch (error) {
      fail(error);
    } finally {
      downloading.current = false;
    }
  };

  const onPress = () => {
    if (status === "ready" && apk.current) {
      install(apk.current.uri).catch(fail);
    } else {
      void downloadAndInstall();
    }
  };

  if (!update) return null;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.iconCircle}>
            <Text style={styles.downloadIcon}>↓</Text>
          </View>

          <Text style={styles.title}>New Version Available</Text>

          <Text style={styles.subtitle}>
            {status === "error"
              ? `Update failed: ${message}`
              : `Music ${update.latestVersion}\n${
                  update.releaseNotes ?? "New features and improvements"
                }`}
          </Text>

          {status === "downloading" ? (
            <>
              <View style={styles.progressBackground}>
                <View
                  style={[styles.progressFill, { width: `${progress}%` }]}
                />
              </View>
              <Text style={styles.percentage}>{progress}%</Text>
              <Text style={styles.footer}>Downloading. Keep the app open.</Text>
            </>
          ) : (
            <Pressable style={styles.button} onPress={onPress}>
              <Text style={styles.buttonText}>
                {status === "ready"
                  ? "Install"
                  : status === "error"
                    ? "Try Again"
                    : "Download"}
              </Text>
            </Pressable>
          )}

          {status === "error" && (
            <Pressable onPress={() => setUpdate(null)}>
              <Text style={styles.footer}>Later</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

// ---------------- STYLES ----------------

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.78)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },

  container: {
    width: "100%",
    backgroundColor: "#171717",
    padding: 26,
    borderRadius: 24,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#292929",
  },

  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#163522",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 18,
  },

  downloadIcon: {
    fontSize: 34,
    color: "#22C55E",
    fontWeight: "800",
  },

  title: {
    fontSize: 21,
    fontWeight: "700",
    color: "#FFFFFF",
  },

  subtitle: {
    fontSize: 13,
    color: "#A3A3A3",
    marginTop: 10,
    textAlign: "center",
  },

  progressBackground: {
    height: 10,
    width: "100%",
    backgroundColor: "#333333",
    borderRadius: 20,
    marginTop: 28,
    overflow: "hidden",
  },

  progressFill: {
    height: 10,
    backgroundColor: "#22C55E",
    borderRadius: 20,
  },

  percentage: {
    fontSize: 34,
    fontWeight: "800",
    color: "#FFFFFF",
    marginTop: 20,
  },

  button: {
    width: "100%",
    backgroundColor: "#22C55E",
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 24,
  },

  buttonText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#000000",
  },

  footer: {
    fontSize: 12,
    color: "#737373",
    marginTop: 22,
    textAlign: "center",
  },
});
