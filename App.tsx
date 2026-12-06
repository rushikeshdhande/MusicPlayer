
import React, { useEffect } from "react";
import {
  Platform,
  View,
  Text,
  Pressable,
} from "react-native";

import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import * as Sentry from "@sentry/react-native";

import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import "./global.css";

import RootNavigator from "./src/core/navigation/RootNavigator";
import { useTheme } from "./src/core/hooks/useTheme";
import { useMediaSessionSync } from "./src/core/hooks/useMediaSessionSync";
import { useNotificationActions } from "./src/core/hooks/useNotificationActions";
import { applyGlobalFont } from "./src/core/utils/globalFont";

import OtaUpdater from "./scripts/OtaUpdater";
import { PlaybackSync } from "./src/core/hooks/useAudioPlayer";

import { navigationIntegration } from "./src/core/navigation/sentryNavigation";

import {
  setupDeleteNotificationChannel,
  registerDeleteNotificationEvents,
} from "./src/core/services/notifications/deleteNotificationService";

import { startPlayLogRecorder } from "./src/core/services/playLogRecorder";

// ========================================
// DEVICE INFORMATION
// ========================================

const mobileName =
  Device.deviceName ||
  Device.modelName ||
  "Unknown Device";

const mobileModel =
  Device.modelName || "Unknown Model";

// ========================================
// SENTRY INITIALIZATION
// ========================================

Sentry.init({
  // तुझा आधीचा Sentry DSN इथे ठेव
  dsn: "https://1ec761a508c7d6a771cb0765b655dc3d@o4512494051917824.ingest.us.sentry.io/4512494058012672",
 debug: false,
  sendDefaultPii: false,
  enableLogs: true,

  tracesSampleRate: 0.1,

  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1,

  integrations: [
    navigationIntegration,
    Sentry.mobileReplayIntegration(),
    Sentry.feedbackIntegration(),
  ],
});

// Global device tags
Sentry.setTag("mobile_name", mobileName);
Sentry.setTag("mobile_model", mobileModel);
Sentry.setTag("app_platform", Platform.OS);

// ========================================
// GLOBAL SETUP
// ========================================

applyGlobalFont();
startPlayLogRecorder();

// ========================================
// MAIN APP
// ========================================

export default Sentry.wrap(function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Inner />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
});

// ========================================
// INNER APP
// ========================================

function Inner() {
  const theme = useTheme();

  // Player / notification sync hooks
  useMediaSessionSync();
  useNotificationActions();

  // Notification setup
  useEffect(() => {
    setupDeleteNotificationChannel().catch((e) =>
      console.warn(
        "[App] setupDeleteNotificationChannel failed:",
        e,
      ),
    );

    try {
      registerDeleteNotificationEvents();
    } catch (e) {
      console.warn(
        "[App] registerDeleteNotificationEvents failed:",
        e,
      );
    }

    if (Platform.OS !== "android") return;

    let cancelled = false;

    (async () => {
      try {
        const cur = await Notifications.getPermissionsAsync();

        if (cancelled) return;

        if (!cur.granted && cur.canAskAgain) {
          await Notifications.requestPermissionsAsync();
        }
      } catch (e) {
        console.warn(
          "[App] notification permission request failed:",
          e,
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // ========================================
  // SENTRY TEST EVENT
  // ========================================

  const testSentry = async () => {
    Sentry.captureException(
      new Error(
        `Sentry test event - Music app - ${mobileName}`,
      ),
    );

    await Sentry.flush();
  };

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.background,
      }}
    >
      <StatusBar
        style={theme.mode === "dark" ? "light" : "dark"}
      />

      {/* DEVELOPMENT SENTRY TEST BUTTON */}

      {/* {__DEV__ && (
        <Pressable
          onPress={testSentry}
          style={{
            position: "absolute",
            top: 60,
            right: 20,
            zIndex: 9999,
            backgroundColor: "#DC2626",
            paddingVertical: 12,
            paddingHorizontal: 16,
            borderRadius: 10,
            elevation: 10,
          }}
        >
          <Text
            style={{
              color: "#FFFFFF",
              fontWeight: "700",
              fontSize: 13,
            }}
          >
            Test Sentry
          </Text>
        </Pressable>
      )} */}

      <OtaUpdater />

      <PlaybackSync />

      <View style={{ flex: 1 }}>
        <RootNavigator />
      </View>
    </View>
  );
}
