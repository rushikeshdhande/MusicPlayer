// src/components/player/RadioExpanded.tsx
// Full-screen player content for LIVE RADIO only (songs / videos keep ExpandedPreview).
import React, { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Image } from "react-native";
import Svg, {
  Defs,
  LinearGradient as SvgLinearGradient,
  Stop,
  Rect,
  Path,
  Circle,
  Line,
} from "react-native-svg";
import { MarqueeTexts } from "../../screens/Player/FullscreenPlayer";
import { SF, sfFont } from "../player/playerShared";

/* ───────────────────────── colour helpers ───────────────────────── */

const hashString = (s: string): number => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};

const hslToHex = (h: number, s: number, l: number): string => {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) =>
    l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = (x: number) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`;
};

/** Dark background colour for stations that have no usable artwork. */
export const radioFallbackColor = (name: string): string =>
  hslToHex(hashString(name || "radio") % 360, 0.35, 0.2);

/* ───────────────────────────── icons ───────────────────────────── */

type IconProps = { size?: number; color?: string };

export const RadioStopIcon = ({ size = 40, color = "#fff" }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Rect x="4.5" y="4.5" width="15" height="15" rx="3" fill={color} />
  </Svg>
);

const RadioPlayIcon = ({ size = 40, color = "#fff" }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path
      d="M7.5 5.2 L19 12 L7.5 18.8 Z"
      fill={color}
      stroke={color}
      strokeWidth={2.6}
      strokeLinejoin="round"
    />
  </Svg>
);

const MoreDotsIcon = ({ size = 34, color = "#fff" }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 34 34">
    <Circle cx="17" cy="9.5" r="2.3" fill={color} />
    <Circle cx="17" cy="17" r="2.3" fill={color} />
    <Circle cx="17" cy="24.5" r="2.3" fill={color} />
  </Svg>
);

const QuoteIcon = ({ size = 30, color = "#fff" }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M5 3.5h14a2.5 2.5 0 0 1 2.5 2.5v9a2.5 2.5 0 0 1-2.5 2.5h-6.2L8.5 21v-3.5H5A2.5 2.5 0 0 1 2.5 15V6A2.5 2.5 0 0 1 5 3.5z"
      stroke={color}
      strokeWidth={2}
      strokeLinejoin="round"
    />
    <Circle cx="9" cy="10" r="1.5" fill={color} />
    <Circle cx="14.5" cy="10" r="1.5" fill={color} />
    <Line
      x1="9"
      y1="10.5"
      x2="8"
      y2="13"
      stroke={color}
      strokeWidth={1.6}
      strokeLinecap="round"
    />
    <Line
      x1="14.5"
      y1="10.5"
      x2="13.5"
      y2="13"
      stroke={color}
      strokeWidth={1.6}
      strokeLinecap="round"
    />
  </Svg>
);

const CastIcon = ({ size = 30, color = "#fff" }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M2.5 8V6.5A2.5 2.5 0 0 1 5 4h14a2.5 2.5 0 0 1 2.5 2.5v11A2.5 2.5 0 0 1 19 20h-6"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Path
      d="M2.5 12.5a7.5 7.5 0 0 1 7.5 7.5"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
    />
    <Path
      d="M2.5 16.5a3.5 3.5 0 0 1 3.5 3.5"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
    />
    <Circle cx="3" cy="20.2" r="1.2" fill={color} />
  </Svg>
);

const QueueIcon = ({ size = 30, color = "#fff" }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="4.5" cy="6.5" r="1.4" fill={color} />
    <Circle cx="4.5" cy="12" r="1.4" fill={color} />
    <Circle cx="4.5" cy="17.5" r="1.4" fill={color} />
    <Line
      x1="9"
      y1="6.5"
      x2="21"
      y2="6.5"
      stroke={color}
      strokeWidth={2.2}
      strokeLinecap="round"
    />
    <Line
      x1="9"
      y1="12"
      x2="21"
      y2="12"
      stroke={color}
      strokeWidth={2.2}
      strokeLinecap="round"
    />
    <Line
      x1="9"
      y1="17.5"
      x2="21"
      y2="17.5"
      stroke={color}
      strokeWidth={2.2}
      strokeLinecap="round"
    />
  </Svg>
);

const RadioWavesIcon = ({ size = 40, color = "#fff" }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="2" fill={color} />
    <Path
      d="M7.8 16.2a6 6 0 0 1 0-8.4"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
    />
    <Path
      d="M16.2 7.8a6 6 0 0 1 0 8.4"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
    />
    <Path
      d="M4.9 19.1a10 10 0 0 1 0-14.2"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
    />
    <Path
      d="M19.1 4.9a10 10 0 0 1 0 14.2"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
    />
  </Svg>
);

/* ───────────────────────── station artwork ───────────────────────── */

/**
 * Station artwork for the big square + mini pill.
 * Radio logos are usually tiny, so small logos are shown as a centred logo on a
 * coloured card instead of being stretched (blurry). Missing / broken logos
 * show a radio-waves placeholder.
 */
export const RadioArt = React.memo(function RadioArt({
  uri,
  name,
  size,
}: {
  uri: string | null;
  name: string;
  size: number;
}) {
  const [mode, setMode] = useState<"loading" | "small" | "large" | "failed">(
    uri ? "loading" : "failed",
  );

  useEffect(() => {
    if (!uri) {
      setMode("failed");
      return;
    }
    let cancelled = false;
    setMode("loading");
    Image.getSize(
      uri,
      (w, h) => {
        if (!cancelled) setMode(Math.min(w, h) >= 300 ? "large" : "small");
      },
      () => {
        if (!cancelled) setMode("failed");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [uri]);

  const hue = hashString(name || "radio") % 360;
  const c1 = hslToHex(hue, 0.4, 0.34);
  const c2 = hslToHex((hue + 30) % 360, 0.4, 0.16);
  const gradId = `radioArtBg${hue}`;

  return (
    <View
      style={{
        width: size,
        height: size,
        overflow: "hidden",
        backgroundColor: c2,
      }}
    >
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <SvgLinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={c1} />
            <Stop offset="1" stopColor={c2} />
          </SvgLinearGradient>
        </Defs>
        <Rect x="0" y="0" width={size} height={size} fill={`url(#${gradId})`} />
      </Svg>

      {mode === "large" && uri ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          fadeDuration={0}
          onError={() => setMode("failed")}
        />
      ) : mode === "small" && uri ? (
        <View style={styles.centered}>
          <Image
            source={{ uri }}
            style={{
              width: size * 0.46,
              height: size * 0.46,
              borderRadius: size * 0.06,
            }}
            resizeMode="contain"
            fadeDuration={0}
            onError={() => setMode("failed")}
          />
        </View>
      ) : mode === "failed" ? (
        <View style={styles.centered}>
          <RadioWavesIcon size={size * 0.38} color="rgba(255,255,255,0.85)" />
        </View>
      ) : null}
    </View>
  );
});

/* ───────────────────────── LIVE progress bar ───────────────────────── */

const BAR_H = 8;

const LiveBar = React.memo(function LiveBar() {
  return (
    <View style={styles.liveRow}>
      <View style={styles.liveSide}>
        <Svg width="100%" height={BAR_H}>
          <Defs>
            <SvgLinearGradient id="radioLiveLeft" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#ffffff" stopOpacity={0.5} />
              <Stop offset="1" stopColor="#ffffff" stopOpacity={0} />
            </SvgLinearGradient>
          </Defs>
          <Rect
            x="0"
            y="0"
            width="100%"
            height={BAR_H}
            rx={BAR_H / 2}
            fill="url(#radioLiveLeft)"
          />
        </Svg>
      </View>

      <Text style={styles.liveText}>LIVE</Text>

      <View style={styles.liveSide}>
        <Svg width="100%" height={BAR_H}>
          <Defs>
            <SvgLinearGradient id="radioLiveRight" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#ffffff" stopOpacity={0} />
              <Stop offset="1" stopColor="#ffffff" stopOpacity={0.5} />
            </SvgLinearGradient>
          </Defs>
          <Rect
            x="0"
            y="0"
            width="100%"
            height={BAR_H}
            rx={BAR_H / 2}
            fill="url(#radioLiveRight)"
          />
        </Svg>
      </View>
    </View>
  );
});

/* ───────────────────── full-screen radio controls ───────────────────── */

type RadioExpandedProps = {
  title: string;
  subtitle: string;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onOpenOptions: () => void;
  onCast: () => void;
  onOpenQueue: () => void;
  /** Height of the block (screen height - top of the block). */
  height: number;
  bottomInset: number;
};

export const RadioExpandedPreview = React.memo(function RadioExpandedPreview({
  title,
  subtitle,
  isPlaying,
  onTogglePlay,
  onOpenOptions,
  onCast,
  onOpenQueue,
  height,
  bottomInset,
}: RadioExpandedProps) {
  return (
    <View style={[styles.root, { height, paddingBottom: bottomInset + 22 }]}>
      {/* station name + menu */}
      <View style={styles.titleRow}>
    <View style={styles.titleCol}>
  <MarqueeTexts
    key={`${title}|${subtitle}`}
    lines={[
      {
        text: title,
        style: styles.title,
        scroll: true,
      },
      ...(subtitle
        ? [
            {
              text: subtitle,
              style: styles.subtitle,
              scroll: true,
            },
          ]
        : []),
    ]}
  />
</View>

        <TouchableOpacity
          onPress={onOpenOptions}
          activeOpacity={0.7}
          style={styles.circleBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <MoreDotsIcon size={32} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* LIVE progress bar */}
      <LiveBar />

      {/* stop / play */}
      <View style={styles.controls}>
        <TouchableOpacity
          onPress={onTogglePlay}
          activeOpacity={0.7}
          style={styles.mainBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          {isPlaying ? (
            <RadioStopIcon size={52} color="#fff" />
          ) : (
            <RadioPlayIcon size={52} color="#fff" />
          )}
        </TouchableOpacity>
      </View>

      {/* bottom row: lyrics (not for radio) · cast · queue */}
      <View style={styles.bottomRow}>
        <TouchableOpacity
          onPress={onOpenQueue}
          activeOpacity={0.7}
          style={styles.bottomBtn}
        >
          <QueueIcon size={30} color="rgba(255,255,255,0.7)" />
        </TouchableOpacity>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  centered: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },

  root: {
    width: "100%",
    paddingHorizontal: 32,
    paddingTop: 22,
  },

  titleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
titleCol: {
  flex: 1,
  minWidth: 0,
  paddingRight: 12,
  overflow: "hidden",
},
title: {
  color: "#ffffff",
  fontSize: 22,
  ...sfFont(SF.regular, "600"),
},
subtitle: {
  color: "rgba(255,255,255,0.62)",
  fontSize: 20,
  marginTop: 2,
  ...sfFont(SF.regular, "400"),
},
  circleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.22)",
    alignItems: "center",
    justifyContent: "center",
  },

  liveRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 30,
  },
  liveSide: {
    flex: 1,
    height: BAR_H,
  },
  liveText: {
    color: "rgba(255,255,255,0.72)",
    fontSize: 15,
    letterSpacing: 0.5,
    paddingHorizontal: 14,
    ...sfFont(SF.regular, "700"),
  },

  controls: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  mainBtn: {
    width: 76,
    height: 76,
    alignItems: "center",
    justifyContent: "center",
  },

  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  bottomBtn: {
    flex: 1,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
