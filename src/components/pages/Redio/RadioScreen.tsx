import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { View, StyleSheet, Animated, Image, Pressable } from "react-native";

import { useSafeAreaInsets } from "react-native-safe-area-context";

import Header from "../../Header";
import TopStatusGlass from "../../TopStatusGlass";

import { useTheme } from "../../../core/hooks/useTheme";
import { showToast } from "../../../core/utils/toast";

import {
  RadioStation,
  getBollywood2010Station,
} from "../../../core/services/radio/radioApi";

import { usePlayerStore } from "../../../core/stores/playerStore";
import { useRadioStore } from "../../../core/stores/radioStore";

import {
  startRadioStation,
  toggleRadioPlayback,
} from "../../../core/services/radio/radioPlayer";

const RADIO_IMAGE = require("../../../../assets/icons/redio.png"); // ✅ resolves to assets/icons/redio.png

const DEFAULT_COLORS = {
  background: "#000000",
  accent: "#fa243c",
};

export default function RadioScreen() {
  const insets = useSafeAreaInsets();

  const themeRaw = useTheme() as any;

  const base = themeRaw?.background
    ? themeRaw
    : (themeRaw?.colors ?? themeRaw?.theme ?? {});

  const COLORS = { ...DEFAULT_COLORS, ...base };

  const scrollY = useMemo(() => new Animated.Value(0), []);

  const radioStation = useRadioStore((s) => s.station);
  const playerPlaying = usePlayerStore((s: any) => s.isPlaying);

  const stationRef = useRef<RadioStation | null>(null);
  const busyRef = useRef(false);

  const [busy, setBusy] = useState(false);

  // Load Bollywood 2010 station
  const getStation = useCallback(async (): Promise<RadioStation> => {
    if (stationRef.current) {
      return stationRef.current;
    }

    const station = await getBollywood2010Station();

    stationRef.current = station;

    return station;
  }, []);

  // Preload station
  useEffect(() => {
    getStation().catch((error) => {
      console.log("[Radio] Station preload failed:", error);
    });
  }, [getStation]);

  // Play / Pause radio
  const onPressImage = useCallback(async () => {
    if (busyRef.current) return;

    busyRef.current = true;
    setBusy(true);

    try {
      const station = await getStation();

      if (radioStation?.stationuuid === station.stationuuid) {
        await toggleRadioPlayback();
      } else {
        await startRadioStation(station);
      }
    } catch (error: any) {
      console.log("[Radio] Playback failed:", error);

      stationRef.current = null;

      showToast(`Radio failed: ${error?.message ?? "unknown"}`);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [getStation, radioStation]);

  return (
    <View style={[styles.container, { backgroundColor: COLORS.background }]}>
      <Header title="Radio" scrollY={scrollY} />

      <View style={[styles.content, { marginTop: 75 + insets.top }]}>
        <Pressable
          onPress={onPressImage}
          disabled={busy}
          style={styles.pressable}
          accessibilityRole="button"
          accessibilityLabel={
            busy
              ? "Please wait"
              : radioStation && playerPlaying
                ? "Pause Bollywood 2010 Radio"
                : "Play Bollywood 2010 Radio"
          }
        >
          <View style={styles.row}>
            <View style={styles.imageWrapper}>
              <Image
                source={RADIO_IMAGE}
                style={styles.image}
                resizeMode="cover"
                fadeDuration={0}
              />
            </View>
           
           
           
          </View>
        </Pressable>
      </View>

      <TopStatusGlass />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  content: {
    flex: 1,
    paddingTop: 20,
    paddingLeft: 20,
  },

  pressable: {
    opacity: 1,
  },

  row: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap", 
    justifyContent: "flex-start",
    gap: 12,
  },

  imageWrapper: {
    width: 100,
    height: 100,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "#1a1a1a",
  },

  image: {
    width: "100%",
    height: "100%",
  },
});
