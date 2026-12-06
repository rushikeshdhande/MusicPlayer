// src/components/playlist/YourEssentials.tsx
import React, { useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  Image,
  Animated,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Header from "../../Header";
import { useTheme } from "../../../core/hooks/useTheme";
import { useUserStore } from "../../../core/stores/userStore";

const HERO_IMG = require("../../../../assets/TopPicsForYouCardImg/detailsscreenyouressentials.png");

const FONT = "serif";

const DEFAULT_COLORS = {
  background: "#2E1B67",
  surface: "#1c1c1e",
  border: "#3a3a3c",
  text: "#ffffff",
  textSecondary: "#a1a1aa",
  primary: "#f92c47",
};

export default function YourEssentialsScreen() {
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();

  const storedName = useUserStore((s: any) => s.name);
  const userName = String(storedName ?? "").trim();

  const themeRaw = useTheme() as any;
  const base =
    themeRaw && typeof themeRaw === "object" && themeRaw.background
      ? themeRaw
      : themeRaw?.colors && typeof themeRaw.colors === "object"
        ? themeRaw.colors
        : themeRaw?.theme && typeof themeRaw.theme === "object"
          ? themeRaw.theme
          : {};

  const COLORS = { ...DEFAULT_COLORS, ...base };
  COLORS.background = "#2E1B67";

  const scrollY = useRef(new Animated.Value(0)).current;

  // âœ… Smaller image size (55% of screen width instead of 75%)
  const imgSize = Math.round(winW * 0.69);

  return (
    <View style={[styles.container, { backgroundColor: COLORS.background }]}>
      <Animated.ScrollView
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true }
        )}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 80,
          alignItems: "center",
          paddingBottom: insets.bottom + 40,
        }}
      >
        <Image
          source={HERO_IMG}
          style={{
            width: imgSize,
            height: imgSize,
            borderRadius: 10,
          }}
          resizeMode="cover"
          fadeDuration={0}
        />

        {/* âœ… Title & Subtitle underneath the image */}
        <View style={styles.textContainer}>
          <Text style={styles.title}>Your Essentials</Text>
          <Text style={styles.subtitle}>
            {userName ? `Music player for ${userName}` : "Music Player"}
          </Text>
        </View>
         
      </Animated.ScrollView>

      <Header
        title="Your Essentials"
        scrollY={scrollY}
        showBack={true}
        titleStyle={{ fontSize: 22 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  textContainer: {
    marginTop: 16,
    alignItems: "center",
    paddingHorizontal: 20,
  },
  title: {
    color: "#ffffff",
    fontSize: 18,        // âœ… reduced from 24
    fontWeight: "500",
    fontFamily: FONT,
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  subtitle: {
  color: "#ffffff",
    fontSize: 18,        // âœ… reduced from 24
    fontWeight: "500",
    fontFamily: FONT,
  },
});