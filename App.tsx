import React, { useEffect } from "react";
import { Platform, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import "./global.css";
import RootNavigator from "./src/navigation/RootNavigator";
import { useTheme } from "./src/hooks/useTheme";
import { useMediaSessionSync } from "./src/hooks/useMediaSessionSync";
import { useNotificationActions } from "./src/hooks/useNotificationActions";
import { applyGlobalFont } from "./src/utils/globalFont";
import OtaUpdater from "./src/components/OtaUpdater";
import {
  setupDeleteNotificationChannel,
  registerDeleteNotificationEvents,
} from "./src/services/notifications/deleteNotificationService";
import { startPlayLogRecorder } from "./src/services/playLogRecorder";
applyGlobalFont();
startPlayLogRecorder();
export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Inner />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Inner() {
  const theme = useTheme();

  // Player / notification sync hooks
  useMediaSessionSync(); // system media card / lock-screen metadata
  useNotificationActions(); // custom notification buttons (Favourite / Shuffle)

  // Notification setup â€” never let it throw synchronously,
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

      <OtaUpdater />

      <View style={{ flex: 1 }}>
        <RootNavigator />
      </View>
    </View>
  );
}


