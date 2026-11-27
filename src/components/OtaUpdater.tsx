
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  Modal,
  View,
  Text,
  StyleSheet,
  Animated,
} from "react-native";
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import * as FileSystem from "expo-file-system/legacy";
import * as IntentLauncher from "expo-intent-launcher";

const VERSION_CHECK_URL =
  "https://rushicdhande.vercel.app/music/version.json";

const MIN_GAP_MS = 30_000;

type RemoteVersionInfo = {
  latestVersion: string;
  downloadUrl: string;
  releaseNotes?: string;
};

export const getOtaInfo = () => ({
  enabled: Updates.isEnabled,
  channel: Updates.channel,
  runtimeVersion: Updates.runtimeVersion,
  updateId: Updates.updateId,
  isEmbeddedLaunch: Updates.isEmbeddedLaunch,
});

function isNewVersionAvailable(
  current: string,
  latest: string
) {
  const a = current.split(".").map(Number);
  const b = latest.split(".").map(Number);

  if (
    [...a, ...b].some(
      (value) => !Number.isInteger(value) || value < 0
    )
  ) {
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

// ---------------- OTA MANUAL CHECK ----------------

export async function checkForUpdatesManually() {
  if (__DEV__ || !Updates.isEnabled) {
    Alert.alert(
      "OTA disabled",
      JSON.stringify(getOtaInfo(), null, 2)
    );
    return;
  }

  try {
    const result = await Updates.checkForUpdateAsync();

    if (!result.isAvailable) {
      Alert.alert(
        "No OTA Update",
        "You are using the latest available update."
      );
      return;
    }

    await Updates.fetchUpdateAsync();

    Alert.alert(
      "OTA Update Ready",
      "Restart the app to apply the changes.",
      [
        { text: "Later", style: "cancel" },
        {
          text: "Restart App",
          onPress: () => void Updates.reloadAsync(),
        },
      ]
    );
  } catch (error: any) {
    Alert.alert(
      "OTA Error",
      String(error?.message ?? error)
    );
  }
}

// ---------------- PROGRESS MODAL ----------------

function DownloadProgressModal({
  visible,
  progress,
  speed,
}: {
  visible: boolean;
  progress: number;
  speed: string;
}) {
  const animatedWidth = useRef(
    new Animated.Value(0)
  ).current;

  useEffect(() => {
    Animated.timing(animatedWidth, {
      toValue: progress,
      duration: 350,
      useNativeDriver: false,
    }).start();
  }, [progress, animatedWidth]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.iconCircle}>
            <Text style={styles.downloadIcon}>↓</Text>
          </View>

          <Text style={styles.title}>
            Downloading Update
          </Text>

          <Text style={styles.subtitle}>
            Downloading the latest Music app...
          </Text>

          <View style={styles.progressBackground}>
            <Animated.View
              style={[
                styles.progressFill,
                {
                  width: animatedWidth.interpolate({
                    inputRange: [0, 100],
                    outputRange: ["0%", "100%"],
                  }),
                },
              ]}
            />
          </View>

          <Text style={styles.percentage}>
            {progress.toFixed(0)}%
          </Text>

          <Text style={styles.speed}>
            {speed}
          </Text>

          <Text style={styles.footer}>
            Please wait. Do not close the app.
          </Text>
        </View>
      </View>
    </Modal>
  );
}

// ---------------- MAIN COMPONENT ----------------

export default function OtaUpdater() {
  const busy = useRef(false);
  const lastCheck = useRef(0);
  const promptedVersion = useRef<string | null>(null);

  const [downloadVisible, setDownloadVisible] =
    useState(false);

  const [downloadProgress, setDownloadProgress] =
    useState(0);

  const [downloadSpeed, setDownloadSpeed] =
    useState("Preparing download...");

  const speedRef = useRef(0);
  const timeRef = useRef(0);

  // ---------------- APK DOWNLOAD ----------------

  const downloadAndInstallApk = async (
    downloadUrl: string
  ) => {
    try {
      if (!FileSystem.cacheDirectory) {
        throw new Error("Cache directory unavailable");
      }

      setDownloadProgress(0);
      setDownloadSpeed("Preparing download...");
      setDownloadVisible(true);

      const apkPath =
        FileSystem.cacheDirectory + "music-update.apk";

      // Remove previously downloaded APK if present
      const existing =
        await FileSystem.getInfoAsync(apkPath);

      if (existing.exists) {
        await FileSystem.deleteAsync(apkPath, {
          idempotent: true,
        });
      }

      timeRef.current = 0;
      speedRef.current = 0;

      const resumable =
        FileSystem.createDownloadResumable(
          downloadUrl,
          apkPath,
          {},
          (downloadStatus) => {
            const written =
              downloadStatus.totalBytesWritten;

            const total =
              downloadStatus.totalBytesExpectedToWrite;

            if (total > 0) {
              const percentage =
                (written / total) * 100;

              setDownloadProgress(percentage);
            }

            const now = Date.now();

            if (timeRef.current === 0) {
              timeRef.current = now;
              speedRef.current = written;
              return;
            }

            const elapsed =
              (now - timeRef.current) / 1000;

            if (elapsed >= 1) {
              const bytesPerSecond =
                (written - speedRef.current) /
                elapsed;

              const mbps =
                bytesPerSecond / (1024 * 1024);

              setDownloadSpeed(
                mbps >= 1
                  ? `${mbps.toFixed(2)} MB/s`
                  : `${Math.max(
                      0,
                      bytesPerSecond / 1024
                    ).toFixed(0)} KB/s`
              );

              timeRef.current = now;
              speedRef.current = written;
            }
          }
        );

      const result =
        await resumable.downloadAsync();

      if (!result || result.status !== 200) {
        throw new Error("APK download failed");
      }

      setDownloadProgress(100);
      setDownloadSpeed("Download complete");

      const contentUri =
        await FileSystem.getContentUriAsync(
          result.uri
        );

      setDownloadVisible(false);

      await IntentLauncher.startActivityAsync(
        "android.intent.action.VIEW",
        {
          data: contentUri,
          type:
            "application/vnd.android.package-archive",
          flags: 1,
        }
      );
    } catch (error: any) {
      setDownloadVisible(false);

      Alert.alert(
        "Update Failed",
        String(error?.message ?? error)
      );
    } finally {
      timeRef.current = 0;
      speedRef.current = 0;
    }
  };

  // ---------------- OTA FALLBACK ----------------

  const checkOta = async () => {
    if (!Updates.isEnabled) return;

    try {
      const result =
        await Updates.checkForUpdateAsync();

      if (!result.isAvailable) return;

      await Updates.fetchUpdateAsync();

      console.log("[OTA] Update downloaded");
    } catch (error) {
      console.log(
        "[OTA] Update check failed:",
        error
      );
    }
  };

  // ---------------- VERSION CHECK ----------------

  useEffect(() => {
    const checkUpdates = async () => {
      if (__DEV__ || busy.current) return;

      if (
        Date.now() - lastCheck.current <
        MIN_GAP_MS
      ) {
        return;
      }

      busy.current = true;
      lastCheck.current = Date.now();

      try {
        const currentVersion =
          Constants.nativeAppVersion ??
          Constants.expoConfig?.version ??
          "0.0.0";

        const response = await fetch(
          `${VERSION_CHECK_URL}?t=${Date.now()}`,
          {
            headers: {
              "Cache-Control": "no-cache",
              Pragma: "no-cache",
            },
          }
        );

        if (!response.ok) {
          throw new Error(
            `Version check failed: ${response.status}`
          );
        }

        const remote: RemoteVersionInfo =
          await response.json();

        if (
          !remote.latestVersion ||
          !remote.downloadUrl
        ) {
          throw new Error("Invalid version.json");
        }

        console.log("[APP VERSION CHECK]", {
          currentVersion,
          latestVersion: remote.latestVersion,
        });

        if (
          isNewVersionAvailable(
            currentVersion,
            remote.latestVersion
          )
        ) {
          if (
            promptedVersion.current !==
            remote.latestVersion
          ) {
            promptedVersion.current =
              remote.latestVersion;

            Alert.alert(
              "New App Version Available",
              `Music ${remote.latestVersion} is available.\n\n${
                remote.releaseNotes ??
                "Update to get the latest features and improvements."
              }`,
              [
                {
                  text: "Download Update",
                  onPress: () => {
                    void downloadAndInstallApk(
                      remote.downloadUrl
                    );
                  },
                },
              ],
              { cancelable: false }
            );
          }

          return;
        }

        await checkOta();
      } catch (error) {
        console.log(
          "[APP VERSION CHECK] Failed:",
          error
        );

        await checkOta();
      } finally {
        busy.current = false;
      }
    };

    void checkUpdates();

    const subscription =
      AppState.addEventListener(
        "change",
        (state) => {
          if (state === "active") {
            void checkUpdates();
          }
        }
      );

    return () => subscription.remove();
  }, []);

  // ---------------- UI ----------------

  return (
    <DownloadProgressModal
      visible={downloadVisible}
      progress={downloadProgress}
      speed={downloadSpeed}
    />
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

  speed: {
    fontSize: 14,
    color: "#22C55E",
    marginTop: 8,
    fontWeight: "600",
  },

  footer: {
    fontSize: 12,
    color: "#737373",
    marginTop: 22,
    textAlign: "center",
  },
});
