import React, { useEffect } from "react";
import { Platform, View, Text, Pressable } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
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
import * as Sentry from '@sentry/react-native';

Sentry.init({
  dsn: 'https://1ec761a508c7d6a771cb0765b655dc3d@o4512494051917824.ingest.us.sentry.io/4512494058012672',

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
applyGlobalFont();
startPlayLogRecorder();
export default Sentry.wrap(function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Inner />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
});

function Inner() {
  const theme = useTheme();
  useEffect(() => {
    if (__DEV__) {
      // Test button वापरून crash trigger करू
    }
  }, []);
  // Player / notification sync hooks
  useMediaSessionSync(); // system media card / lock-screen metadata
  useNotificationActions(); // custom notification buttons (Favourite / Shuffle)

  // Notification setup - never let it throw synchronously,
  // and always request permission on Android.
  useEffect(() => {
    setupDeleteNotificationChannel().catch((e) =>
      console.warn("[App] setupDeleteNotificationChannel failed:", e),
    );

    try {
      registerDeleteNotificationEvents();
    } catch (e) {
      console.warn("[App] registerDeleteNotificationEvents failed:", e);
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
        console.warn("[App] notification permission request failed:", e);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <StatusBar style={theme.mode === "dark" ? "light" : "dark"} />

      {/* {__DEV__ && (
        <Pressable
          onPress={() => {
            Sentry.captureException(
              new Error("Sentry test event - Music app"),
            );
          }}
          style={{
            position: "absolute",
            top: 60,
            right: 20,
            zIndex: 9999,
            backgroundColor: "red",
            padding: 12,
            borderRadius: 8,
          }}
        >
          <Text style={{ color: "white" }}>Test Sentry</Text>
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