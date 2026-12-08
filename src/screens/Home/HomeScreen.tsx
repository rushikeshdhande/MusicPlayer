import { uniqueById } from "../../utils/uniqueById";
// src/screens/HomeScreen.tsx
import React, {
  useCallback,
  useEffect,
   useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Pressable,
  Animated,
  useWindowDimensions,
  RefreshControl,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  useNavigation,
  useIsFocused,
  useScrollToTop,
} from "@react-navigation/native";
import Svg, {
  Path,
  Defs,
  LinearGradient as SvgLinearGradient,
  Stop,
  Rect,
} from "react-native-svg";
import { LinearGradient } from "expo-linear-gradient";
import { getColors } from "react-native-image-colors";
import { getCachedTags } from "../../services/audioTags/tagService";
import { useId3Tags } from "../../hooks/useId3Tags";
import Header from "../../components/layout/Header";
import { useSettingsStore } from "../../store/settingsStore";
import { ALL_SONGS as REMOTE_ALL_SONGS } from "../../services/api/remoteAlbums";
import { ScreenLoader } from "../../components/common/Loader";
import TopStatusGlass from "../../components/layout/TopStatusGlass";
import { useTheme } from "../../hooks/useTheme";
import { useAudioPlayer } from "../../hooks/useAudioPlayer";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMediaScanner } from "../../hooks/useMediaScanner";
import { useMediaStore } from "../../store/mediaStore";
import { usePlayerStore } from "../../store/playerStore";
import { usePlayHistoryStore } from "../../store/playHistoryStore";
import { useArtworkCache } from "../../hooks/useArtworkCache";
import { useVideoStore } from "../../store/videoStore";
import { useUserStore } from "../../store/userStore";
import { useRadioStore } from "../../store/radioStore"; // 👈 Added for Radio
import { MUSIC_VIDEOS } from "../../data/musicVideos";
import { showToast } from "../../utils/toast";
import {
  cleanSiteName,
  isUnknownArtist,
  UNKNOWN_ARTIST,
} from "../../utils/cleanSiteName";
import { resolveArtistName } from "../../utils/resolveArtist";
import { REMOTE_ALBUMS } from "../../services/api/remoteAlbums";
import {
  startRadioStation,
  toggleRadioPlayback,
} from "../../services/radio/radioPlayer"; // 👈 Added for Radio

const RADIO_IMAGE = require("../../../assets/icons/radio.webp"); // ✅ // 👈 Radio Image

const VIDEO_BY_ID: Record<string, any> = {};
MUSIC_VIDEOS.forEach((v: any) => {
  VIDEO_BY_ID[v.id] = v;
});

const FONT = "serif";
const SECTION_TITLE_SIZE = 20;
const MUSIC_DEFAULT_PNG = require("../../../assets/images/music-default.png");
const FAV_PAGE_PNG = require("../../../assets/images/favourite-hero.png");
const YOUR_ESSENTIALS_PNG = require("../../../assets/images/home/your-essentials.webp");
const GET_UP_DESC =
  "Whether it's a weekday morning or Saturday night, get going with this personalised set of upbeat music. Refreshed every Monday.";
const FAV_DESC = "All the songs that made you reach for the star.";
// ── Animated gradient palettes for the Get Up card ──────────────────────
// ── Animated gradient palettes for the Get Up card (orange / warm) ─────
// ── Animated gradient palettes for the Get Up card (orange / warm) ─────
type GradientColors = readonly [string, string, string, string];
const GETUP_GRADIENTS: ReadonlyArray<GradientColors> = [
  // 1. The exact match from your image: Deep Red -> Bright Orange -> Bright Yellow -> Pink highlight
  ["#DA030D", "#FA6C07", "#d10a49", "#FC3758"], 

  // 2. Fire flow: Crimson -> Red Orange -> Yellow -> Bright Yellow
  ["#CD0311", "#F94F01", "#f91cb3", "#FAE421"], 

  // 3. Warm glow: Fire Red -> Warm Orange -> Golden Orange -> Orange
  ["#F00D03", "#F97909", "#F8AD10", "#FA5F05"], 

  // 4. Intense heat: Bright Red -> Scarlet -> Red Orange -> Pink
  ["#F62C03", "#F94106", "#F94F01", "#FC3758"], 

  // 5. Full spectrum: Deep Red -> Orange -> Yellow -> Pink
  ["#DA030D", "#FA5F05", "#f91c6d", "#FC3758"] 
];
const GETUP_CYCLE_MS = 5000;
const GETUP_FADE_MS = 1600;
const GETUP_PAD = 14;
const EMPTY_FAV: Record<string, boolean> = {};

const NO_ALBUM_RE =
  /^(<?\s*(unknown(\s+album)?|n\/?a|untitled(\s+album)?|various(\s+artists?)?|none|null|no\s+album|-+)\s*>?)$/i;
const NO_TITLE_RE =
  /^(<?\s*(unknown(\s+song)?|n\/?a|untitled|none|null|-+)\s*>?)$/i;
const hasRealAlbum = (s: any): boolean => {
  const a = String(s?.album ?? "").trim();
  return !!a && !NO_ALBUM_RE.test(a);
};

// Album name if valid, otherwise the song name
const albumOrSongLabel = (s: any): string =>
  hasRealAlbum(s) ? String(s.album).trim() : String(s?.title ?? "").trim();
const stripSiteSuffix = (raw: string): string => {
  if (!raw) return "";
  return raw
    .replace(/\s*[\(\[]\s*[^\)\]]*\.[a-z]{2,6}\s*[\)\]]\s*$/gi, "")
    .replace(
      /\s+[a-z0-9\-]+\.(?:com|net|org|in|pm|cc|tv|fm|io|me|co|pk|se|xyz|online|site|app|info|club|live|mobi|ws|us|uk)\s*$/gi,
      "",
    )
    .trim();
};

const parseArtistTitle = (raw: string): { artist: string; title: string } => {
  if (!raw) return { artist: "", title: "" };
  const cleaned = stripSiteSuffix(raw);
  const m = cleaned.match(/^(.{2,100}?)\s+[-–—]\s+(.{1,200})$/);
  if (m) {
    const left = m[1].trim();
    const right = m[2].trim();
    if (
      left.length >= 2 &&
      left.length <= 80 &&
      right.length >= 1 &&
      !/^\d+\s/.test(left)
    ) {
      return { artist: left, title: right };
    }
  }
  return { artist: "", title: cleaned };
};

const pickArtist = (...candidates: any[]): string => {
  for (const c of candidates) {
    const name = cleanSiteName(c, false);
    if (name && !isUnknownArtist(name) && !/^various artists\.?$/i.test(name)) {
      return name;
    }
  }
  return "";
};

const resolveDisplayArtist = (
  songCandidates: any[],
  albumCandidates: any[],
): string =>
  pickArtist(...songCandidates) ||
  pickArtist(...albumCandidates) ||
  UNKNOWN_ARTIST;
const MIN_LOADER_MS = 600;   // avoids a quick flash of the loader
const MAX_LOADER_MS = 6000;  // safety limit so it can never hang
const MAX_SONGS = 10;
const MAX_RECENT_PLAYED = 10;
const STORAGE_LAST_RADIO = "@home_last_radio";
const TOP_CARD_W = 220;
const SONG_CARD = 135;
const VIDEO_CARD_W = SONG_CARD;
const CARD_GAP = 12;
const TOP_TOTAL = 10;
const SHUFFLE_EVERY_MS = 45 * 1000;
const TOP_INFO_H = 70;
const TOP_DEEP_FACTOR = 0.6;
const TOP_INFO_BG_ALPHA = 0.9;
const TOP_SHADOW_OPACITY = 0.55;
const TOP_SHADOW_RADIUS = 8;
const TOP_FADE_START = 0.6;
const EMPTY: any[] = [];

const ART_KEEP: Record<string, string> = {};

let SCAN_STARTED = false;

const DEFAULT_COLORS = {
  background: "#000000",
  surface: "#1c1c1e",
  surfaceLight: "#2c2c2e",
  border: "#3a3a3c",
  text: "#ffffff",
  textSecondary: "#a1a1aa",
  textMuted: "#71717a",
  primary: "#f92c47",
};

type DeckItem =
  | { kind: "getup"; key: string }
  | { kind: "essentials"; key: string }
  | { kind: "fav"; key: string }
  | { kind: "song"; key: string; song: any };

const mulberry32 = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const seededShuffle = <T,>(arr: T[], seed: number): T[] => {
  const out = arr.slice();
  const rnd = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const ChevronRightIcon = ({
  size = 20,
  color = "#fff",
}: {
  size?: number;
  color?: string;
}) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M9 5l7 7-7 7"
      stroke={color}
      strokeWidth={2.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const getTimestamp = (song: any): number => {
  const candidates = [
    song?.dateAdded,
    song?.createdAt,
    song?.modificationTime,
    song?.creationTime,
    song?.timestamp,
    song?.addedAt,
  ];
  for (const c of candidates) {
    if (typeof c === "number" && Number.isFinite(c) && c > 0) return c;
    if (typeof c === "string") {
      const t = Date.parse(c);
      if (!isNaN(t)) return t;
    }
  }
  return 0;
};

const TOP_CARD_FALLBACK = "#1c1c1e";

const darkenHexSimple = (hex: string, factor: number): string => {
  let h = (hex || "").trim().replace(/^#/, "");
  if (h.length === 3)
    h = h
      .split("")
      .map((c) => c + c)
      .join("");
  if (h.length !== 6) return hex;
  const r = parseInt(h.slice(0, 2), 16),
    g = parseInt(h.slice(2, 4), 16),
    b = parseInt(h.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return hex;
  const d = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n * factor)))
      .toString(16)
      .padStart(2, "0");
  return `#${d(r)}${d(g)}${d(b)}`;
};

const hexToRgb = (hex: string): [number, number, number] | null => {
  let h = (hex || "").trim().replace(/^#/, "");
  if (h.length === 3)
    h = h
      .split("")
      .map((c) => c + c)
      .join("");
  if (h.length !== 6) return null;
  const r = parseInt(h.slice(0, 2), 16),
    g = parseInt(h.slice(2, 4), 16),
    b = parseInt(h.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return null;
  return [r, g, b];
};

const withAlpha = (hex: string, a: number): string => {
  const rgb = hexToRgb(hex);
  return rgb ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})` : hex;
};

const mixHex = (fg: string, bg: string, a: number): string => {
  const f = hexToRgb(fg),
    b = hexToRgb(bg);
  if (!f || !b) return fg;
  const m = (i: number) =>
    Math.round(f[i] * a + b[i] * (1 - a))
      .toString(16)
      .padStart(2, "0");
  return `#${m(0)}${m(1)}${m(2)}`;
};

const topCardColorCache = new Map<string, string>();

const useTopCardColor = (uri: string | null): string => {
  const [color, setColor] = useState<string>(() => {
    if (!uri) return TOP_CARD_FALLBACK;
    return topCardColorCache.get(uri) ?? TOP_CARD_FALLBACK;
  });

  useEffect(() => {
    if (!uri) {
      setColor(TOP_CARD_FALLBACK);
      return;
    }
    const cached = topCardColorCache.get(uri);
    if (cached) {
      setColor(cached);
      return;
    }
    let cancelled = false;
    getColors(uri, { fallback: TOP_CARD_FALLBACK, cache: true, key: uri })
      .then((result: any) => {
        let picked = TOP_CARD_FALLBACK;
        if (result?.platform === "ios")
          picked = result.primary || result.background || TOP_CARD_FALLBACK;
        else
          picked =
            result?.dominant ||
            result?.average ||
            result?.darkVibrant ||
            TOP_CARD_FALLBACK;
        topCardColorCache.set(uri, picked);
        if (topCardColorCache.size > 100)
          topCardColorCache.delete(
            topCardColorCache.keys().next().value as string,
          );
        if (!cancelled) setColor(picked);
      })
      .catch(() => {
        if (!cancelled) setColor(TOP_CARD_FALLBACK);
      });
    return () => {
      cancelled = true;
    };
  }, [uri]);

  return color;
};

// ── Get Up card (animated gradient) ─────────────────────────────────────
const GetUpVideoCard = React.memo(function GetUpVideoCard({
  width, height, styles, onPress,
}: { width: number; height: number; styles: any; onPress: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [desc, setDesc] = useState<{ text: string; more: boolean } | null>(null);

  // ── Gradient crossfade animation ─────────────────────────────────────
  const [gradIdx, setGradIdx] = useState(0);
  const gradFade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const tick = () => {
      if (cancelled) return;
      Animated.timing(gradFade, {
        toValue: 1,
        duration: GETUP_FADE_MS,
        // JS driver: setValue reset in useLayoutEffect is applied synchronously,
        // so no single-frame flash when the palette swaps at the end.
        useNativeDriver: false,
      }).start(({ finished }) => {
        if (!finished || cancelled) return;
        setGradIdx((i) => (i + 1) % GETUP_GRADIENTS.length);
        timer = setTimeout(tick, GETUP_CYCLE_MS);
      });
    };

    timer = setTimeout(tick, GETUP_CYCLE_MS);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      gradFade.stopAnimation();
      gradFade.setValue(0);
    };
  }, [gradFade]);

  // Reset the fade to 0 right after the palette index swaps — this runs
  // synchronously before paint, so the top layer stays hidden while the
  // bottom layer already shows the new current palette. No flash.
  useLayoutEffect(() => {
    gradFade.setValue(0);
  }, [gradIdx, gradFade]);

  const onMeasure = useCallback((e: any) => {
    const lines: { text: string }[] = e?.nativeEvent?.lines ?? [];
    let next: { text: string; more: boolean };
    if (lines.length <= 2) next = { text: GET_UP_DESC, more: false };
    else {
      const first = lines[0].text ?? "";
      let second = (lines[1].text ?? "").replace(/\s+$/, "");
      second = second
        .slice(0, Math.max(0, second.length - 6))
        .replace(/[\s,.;:!\-–—]+$/, "");
      next = { text: first + second + "…", more: true };
    }
    setDesc((prev) =>
      prev && prev.text === next.text && prev.more === next.more ? prev : next,
    );
  }, []);

  return (
    <View style={{ width, marginRight: CARD_GAP }}>
      <Pressable
        onPress={onPress}
        android_ripple={{ color: "transparent" }}
        style={[
          styles.topCard,
          { width, height, backgroundColor: "#101010", overflow: "hidden" },
        ]}
      >
        {/* Animated gradient background (two stacked layers) */}
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: "#101010" }]}
        >
          {/* Bottom: current palette */}
          <LinearGradient
            colors={GETUP_GRADIENTS[gradIdx]!}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          {/* Top: next palette, fades in over current */}
          <Animated.View
            style={[StyleSheet.absoluteFill, { opacity: gradFade }]}
            pointerEvents="none"
          >
            <LinearGradient
              colors={GETUP_GRADIENTS[(gradIdx + 1) % GETUP_GRADIENTS.length]!}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        </View>

        <View style={styles.getUpCenter} pointerEvents="none">
          <Text style={styles.getUpText}>Get Up!</Text>
        </View>
        <View style={styles.getUpDescWrap}>
          <Text
            style={[styles.getUpDesc, styles.getUpMeasure]}
            onTextLayout={onMeasure}
            pointerEvents="none"
          >
            {GET_UP_DESC}
          </Text>
          <View style={styles.getUpDescInner}>
            {!desc ? (
              <Text style={styles.getUpDesc} numberOfLines={2}>
                {GET_UP_DESC}
              </Text>
            ) : desc.more && !expanded ? (
              <Text style={styles.getUpDesc}>
                {desc.text}
                <Text style={styles.getUpMore} onPress={() => setExpanded(true)}>
                  {""}
                </Text>
              </Text>
            ) : (
              <Text style={styles.getUpDesc}>
                {GET_UP_DESC}
                {desc.more ? (
                  <Text style={styles.getUpMore} onPress={() => setExpanded(false)}>
                    {""}
                  </Text>
                ) : null}
              </Text>
            )}
          </View>
        </View>
      </Pressable>
    </View>
  );
});
// ── Your Essentials card ────────────────────────────────────────────────
const YourEssentialsCard = React.memo(function YourEssentialsCard({
  width,
  height,
  styles,
  onPress,
}: {
  width: number;
  height: number;
  styles: any;
  onPress: () => void;
}) {
  return (
    <View style={{ width, marginRight: CARD_GAP }}>
      <Pressable
        onPress={onPress}
        android_ripple={{ color: "transparent" }}
        style={[
          styles.topCard,
          { width, height, backgroundColor: "#000", overflow: "hidden" },
        ]}
      >
        {({ pressed }) => (
          <>
            <View
              style={{
                flex: 1,
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <Image
                source={YOUR_ESSENTIALS_PNG}
                style={{ width, height, borderRadius: 12 }}
                resizeMode="stretch"
                fadeDuration={0}
              />
            </View>
            <View style={styles.cardBottomText} pointerEvents="none">
              <Text style={styles.topLabel}>Made for you</Text>
              <Text numberOfLines={1} style={styles.topName}>
                Your Essentials
              </Text>
            </View>
            {pressed && (
              <View style={styles.pressOverlay} pointerEvents="none" />
            )}
          </>
        )}
      </Pressable>
    </View>
  );
});

// ── Favourite card ──────────────────────────────────────────────────────
const FavouriteCard = React.memo(function FavouriteCard({
  width,
  height,
  styles,
  onPress,
}: {
  width: number;
  height: number;
  styles: any;
  onPress: () => void;
}) {
  const iconSize = Math.round(width * 0.82);
  return (
    <View style={{ width, marginRight: CARD_GAP }}>
      <Pressable
        onPress={onPress}
        android_ripple={{ color: "transparent" }}
        style={[styles.topCard, { width, height, backgroundColor: "#9e9e9e" }]}
      >
        {({ pressed }) => (
          <>
            <View style={styles.favIconWrap} pointerEvents="none">
              <Image
                source={FAV_PAGE_PNG}
                style={{ width: iconSize, height: iconSize, borderRadius: 10 }}
                resizeMode="contain"
                fadeDuration={0}
              />
            </View>
            <View style={styles.cardBottomText} pointerEvents="none">
              <Text style={styles.topLabel}>Made by you</Text>
              <Text numberOfLines={1} style={styles.topName}>
                Favourite Songs
              </Text>
              <Text numberOfLines={2} style={styles.favDesc}>
                {FAV_DESC}
              </Text>
            </View>
            {pressed && (
              <View style={styles.pressOverlay} pointerEvents="none" />
            )}
          </>
        )}
      </Pressable>
    </View>
  );
});

// ── Top pick card ───────────────────────────────────────────────────────
const TopPickCard = React.memo(function TopPickCard({
  pick,
  index,
  width,
  height,
  imgH,
  styles,
  onPress,
}: {
  pick: any;
  index: number;
  width: number;
  height: number;
  imgH: number;
  styles: any;
  onPress: () => void;
}) {
  const uri = (pick.artwork as string | undefined) || null;
  const color = useTopCardColor(uri);
  const [artFailed, setArtFailed] = useState(false);
  useEffect(() => {
    setArtFailed(false);
  }, [uri]);

  const darkerColor = useMemo(() => darkenHexSimple(color, 0.55), [color]);
  const deepColor = useMemo(
    () => darkenHexSimple(color, TOP_DEEP_FACTOR),
    [color],
  );
  const infoBlend = useMemo(
    () => mixHex(deepColor, TOP_CARD_FALLBACK, TOP_INFO_BG_ALPHA),
    [deepColor],
  );

  const safeId =
    `${index}_` + String(pick.id ?? "").replace(/[^a-zA-Z0-9]/g, "");
  const gradientId = `tpcBg${safeId}`,
    bottomFadeId = `tpcBtm${safeId}`,
    topShadeId = `tpcTop${safeId}`;

  const rawAlbum = String(pick.album ?? "").trim();
  const rawTitle = String(pick.title ?? "").trim();
  const rawArtist = String(pick.artist ?? "").trim();
  const rawFilename = (pick as any).filename
    ? String((pick as any).filename)
        .replace(/\.[^/.]+$/, "")
        .trim()
    : "";

  const movieName = rawAlbum && !NO_ALBUM_RE.test(rawAlbum) ? rawAlbum : "";
  const songTitle = rawTitle && !NO_TITLE_RE.test(rawTitle) ? rawTitle : "";
  const artistName = rawArtist || UNKNOWN_ARTIST;
  const primaryName = movieName || songTitle || rawFilename || "";
  const hasArt = !!uri && !artFailed;
  const defaultArtSize = Math.round(width * 0.82);

  return (
    <Pressable
      onPress={onPress}
      style={{ width, marginRight: CARD_GAP }}
      android_ripple={{ color: "transparent" }}
    >
      {({ pressed }) => (
        <View
          style={[
            styles.topCardShadow,
            { shadowColor: deepColor, backgroundColor: TOP_CARD_FALLBACK },
            !hasArt && { shadowOpacity: 0, elevation: 0 },
          ]}
        >
          <View
            style={[styles.topCard, { backgroundColor: TOP_CARD_FALLBACK }]}
          >
            <View style={{ width, height: imgH }}>
              <Svg width={width} height={imgH} style={StyleSheet.absoluteFill}>
                <Defs>
                  <SvgLinearGradient
                    id={gradientId}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <Stop offset="0" stopColor={color} stopOpacity={1} />
                    <Stop offset="1" stopColor={darkerColor} stopOpacity={1} />
                  </SvgLinearGradient>
                </Defs>
                <Rect
                  x="0"
                  y="0"
                  width="100%"
                  height="100%"
                  fill={`url(#${gradientId})`}
                />
              </Svg>
              {uri && !artFailed ? (
                <Image
                  source={{ uri }}
                  style={StyleSheet.absoluteFill}
                  resizeMode="cover"
                  fadeDuration={0}
                  onError={() => setArtFailed(true)}
                />
              ) : (
                <View style={styles.noArtWrap} pointerEvents="none">
                  <Image
                    source={MUSIC_DEFAULT_PNG}
                    style={{
                      width: defaultArtSize,
                      height: defaultArtSize,
                      borderRadius: 10,
                      backgroundColor: "#1c1c1e",
                      borderWidth: 1,
                      borderColor: "rgba(255,255,255,0.3)",
                    }}
                    resizeMode="contain"
                    fadeDuration={0}
                  />
                </View>
              )}
              <Svg
                width={width}
                height={imgH}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              >
                <Defs>
                  <SvgLinearGradient
                    id={topShadeId}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <Stop offset="0" stopColor="#000" stopOpacity={0.22} />
                    <Stop offset="0.28" stopColor="#000" stopOpacity={0} />
                  </SvgLinearGradient>
                </Defs>
                <Rect
                  x="0"
                  y="0"
                  width="100%"
                  height="100%"
                  fill={`url(#${topShadeId})`}
                />
              </Svg>
              <Svg
                width={width}
                height={imgH}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              >
                <Defs>
                  <SvgLinearGradient
                    id={bottomFadeId}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <Stop
                      offset={TOP_FADE_START}
                      stopColor={infoBlend}
                      stopOpacity={0}
                    />
                    <Stop
                      offset={TOP_FADE_START + (1 - TOP_FADE_START) * 0.4}
                      stopColor={infoBlend}
                      stopOpacity={0.38}
                    />
                    <Stop
                      offset={TOP_FADE_START + (1 - TOP_FADE_START) * 0.75}
                      stopColor={infoBlend}
                      stopOpacity={0.82}
                    />
                    <Stop offset="1" stopColor={infoBlend} stopOpacity={1} />
                  </SvgLinearGradient>
                </Defs>
                <Rect
                  x="0"
                  y="0"
                  width="100%"
                  height="100%"
                  fill={`url(#${bottomFadeId})`}
                />
              </Svg>
            </View>
            <View
              style={[
                styles.topInfo,
                { backgroundColor: withAlpha(deepColor, TOP_INFO_BG_ALPHA) },
              ]}
            >
              <Text style={styles.topLabel}>Made for you</Text>
              {primaryName ? (
                <Text numberOfLines={1} style={styles.topName}>
                  {primaryName}
                </Text>
              ) : null}
              {artistName ? (
                <Text numberOfLines={1} style={styles.topMovieName}>
                  {artistName}
                </Text>
              ) : null}
            </View>
            {pressed && (
              <View style={styles.pressOverlay} pointerEvents="none" />
            )}
          </View>
        </View>
      )}
    </Pressable>
  );
});

export default function HomeScreen() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();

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
  const styles = useMemo(() => createStyles(COLORS), [themeRaw]); // eslint-disable-line

  const storedName = useUserStore((s: any) => s.name);
  const userLoaded = useUserStore((s: any) => s.loaded);
  const loadUser = useUserStore((s: any) => s.load);

  useEffect(() => {
    if (userLoaded) return;
    Promise.resolve(loadUser?.()).catch(() => {});
  }, [userLoaded, loadUser]);

  const audio = useAudioPlayer() as any;
  const { loadAndPlay } = audio;
  const currentPlayingId: string | undefined =
    audio.currentId ?? audio.currentSongId ?? audio.current?.id;
  const isPlaying: boolean = !!usePlayerStore((s) => s.isPlaying);
  const { scanAll } = useMediaScanner() as any;

const localSongs: any[] = useMediaStore((s: any) => s.songs ?? EMPTY);
const localSongsEnabled = useSettingsStore((s) => s.localSongsEnabled);
const remoteSongsEnabled = useSettingsStore((s) => s.remoteSongsEnabled);

const songs = useMemo(() => {
  const locals = localSongsEnabled ? localSongs : [];
  const remotes = remoteSongsEnabled ? REMOTE_ALL_SONGS : [];
  return uniqueById<any>([...locals, ...remotes]);
}, [localSongs, localSongsEnabled, remoteSongsEnabled]);
  const { artworkMap } = useArtworkCache(songs);
  const { tagData } = useId3Tags(songs);
  const playQueue = useVideoStore((s: any) => s.playQueue);

  const recentItems = usePlayHistoryStore((s) => s.recentItems);
  const playCounts = usePlayHistoryStore((s) => s.counts);
  const recordVideoPlay = usePlayHistoryStore((s) => s.recordVideoPlay);
  
  // 👈 Radio State
  const radioStation = useRadioStore((s) => s.station);

  // Remember the last station, even after a song replaces the radio
  const [lastRadio, setLastRadio] = useState<any>(null);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_LAST_RADIO)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw);
        setLastRadio((current: any) => current ?? saved);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!radioStation) return;
    setLastRadio(radioStation);
    AsyncStorage.setItem(
      STORAGE_LAST_RADIO,
      JSON.stringify(radioStation),
    ).catch(() => {});
  }, [radioStation]);

  const favorites: Record<string, boolean> = useMediaStore(
    (s: any) => s.favoritesSong ?? EMPTY_FAV,
  );
  const favCount = useMemo(
    () => songs.filter((s: any) => !!favorites[s.id || s._id]).length,
    [songs, favorites],
  );

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [scanning, setScanning] = useState(false);
  const [appReady, setAppReady] = useState(false);
const mountedAt = useRef(Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const scanStarted = useRef(SCAN_STARTED);

  useEffect(() => {
    Object.keys(artworkMap).forEach((id) => {
      const uri = artworkMap[id];
      if (uri) ART_KEEP[id] = uri;
    });
  }, [artworkMap]);

  const prevSongIds = useRef<Set<string>>(new Set());

  useEffect(() => {
    const currentIds = new Set<string>();
    for (const s of songs) {
      const id = s.id || s._id;
      if (id) currentIds.add(id);
    }

    if (prevSongIds.current.size > 0 && currentIds.size > 0) {
      const deleted: string[] = [];
      prevSongIds.current.forEach((id) => {
        if (!currentIds.has(id)) deleted.push(id);
      });
      if (deleted.length > 0) {
        const deletedSet = new Set(deleted);
        const currentId =
          audio.currentId ??
          audio.currentSongId ??
          audio.current?.id ??
          audio.playingId;
        if (currentId && deletedSet.has(currentId)) {
          try {
            audio.stop?.();
            audio.pause?.();
            audio.stopAll?.();
          } catch {}
        }
        try {
          audio.removeFromQueue?.(deleted);
          audio.removeSongs?.(deleted);
          audio.filterQueue?.((x: any) => !deletedSet.has(x.id));
        } catch {}
        try {
          const queue: any[] =
            (useVideoStore as any).getState().playQueue ?? [];
          const filtered = queue.filter((v: any) => !deletedSet.has(v.id));
          if (filtered.length !== queue.length) {
            (useVideoStore as any).getState().setPlayQueue?.(filtered);
            (useVideoStore as any).setState?.({ playQueue: filtered });
          }
        } catch {}
        try {
          const hist = (usePlayHistoryStore as any).getState();
          hist.removeItems?.(deleted);
          hist.pruneIds?.(deleted);
          hist.removeFromRecent?.(deleted);
        } catch {}
        try {
          (useMediaStore as any).getState().removeFavourites?.(deleted);
          (useMediaStore as any).getState().pruneFavourites?.(deleted);
        } catch {}
        showToast(
          deleted.length === 1
            ? "Song deleted"
            : `${deleted.length} songs deleted`,
        );
      }
    }
    if (currentIds.size > 0) prevSongIds.current = currentIds;
  }, [songs, audio]);
const localAlbumArtistMap = useMemo(() => {
  const map: Record<string, string> = {};
  songs.forEach((s: any) => {
    const id = s.id || s._id;
    const tags: any = (tagData as any)?.[id] ?? getCachedTags(id) ?? {};
    const album = cleanSiteName(tags.album ?? s.album, false).trim();
    if (!hasRealAlbum({ album })) return;
    const key = album.toLowerCase();
    if (map[key]) return;
    const artist = pickArtist(tags.albumArtist, s.albumArtist);
    if (artist) map[key] = artist;
  });
  return map;
}, [songs, tagData]);

  const libSongs = useMemo(
    () =>
      songs.map((s: any) => {
        const id = s.id || s._id;

        const rawTitle = String(
          (s.title && String(s.title).trim()) ||
            (s.filename
              ? String(s.filename)
                  .replace(/\.[^/.]+$/, "")
                  .trim()
              : "") ||
            "",
        );

        const catalogAlbum = REMOTE_ALBUMS.find((a) =>
          a.songs.some(
            (r) =>
              String(r.id) === String(s.id) ||
              String(r.numericId) === String(s.id),
          ),
        );

        const catalogSong = catalogAlbum?.songs.find(
          (r) =>
            String(r.id) === String(s.id) ||
            String(r.numericId) === String(s.id),
        );

        const parsed = parseArtistTitle(rawTitle);
const tags: any = (tagData as any)?.[id] ?? getCachedTags(id) ?? {};

const albumArtist = pickArtist(
  tags.albumArtist,
  s.albumArtist,
  (catalogSong as any)?.albumArtist,
  (catalogAlbum as any)?.albumArtist,
  (catalogAlbum as any)?.artist,
  localAlbumArtistMap[
    cleanSiteName(tags.album ?? s.album, false).trim().toLowerCase()
  ],
);

const artist = resolveDisplayArtist(
  [tags.artist, s.artist, (catalogSong as any)?.artist], // 1. song artist
  [albumArtist, parsed.artist], // 2. album artist, 3. from title
);
        const title =
          parsed.title ||
          cleanSiteName(rawTitle) ||
          "Unknown song";

        const album =
          catalogAlbum?.name ||
          cleanSiteName(s.album, false) ||
          "";

        return {
          ...s,
          id,
          title,
          artist,
          albumArtist,
          album,
          artwork: s.artwork ?? s.artworkUri ?? artworkMap[id] ?? ART_KEEP[id],
        };
      }),
[songs, artworkMap, localAlbumArtistMap, tagData],
  );

  const remoteSongs = useMemo(
    () =>
      libSongs.filter((song: any) =>
        /^https?:\/\//i.test(String(song.uri ?? song.url ?? song.path ?? "")),
      ),
    [libSongs],
  );

  const songById = useMemo(() => {
    const m: Record<string, any> = {};
    remoteSongs.forEach((s: any) => {
      m[s.id] = s;
    });
    return m;
  }, [remoteSongs]);
const allSongById = useMemo(() => {
  const m: Record<string, any> = {};

  libSongs.forEach((s: any) => {
    if (s.id) {
      m[String(s.id)] = s;
    }
  });

  return m;
}, [libSongs]);
  const recentSongs = useMemo(() => {
    const indexed = remoteSongs.map((s: any, i: number) => ({
      song: s,
      ts: getTimestamp(s),
      i,
    }));
    indexed.sort((a, b) => {
      const aArt = a.song.artwork ? 1 : 0,
        bArt = b.song.artwork ? 1 : 0;
      if (aArt !== bArt) return bArt - aArt;
      const aHas = a.ts > 0,
        bHas = b.ts > 0;
      if (aHas && bHas && a.ts !== b.ts) return b.ts - a.ts;
      if (aHas && !bHas) return -1;
      if (!aHas && bHas) return 1;
      const at = (a.song.title || "").toLowerCase(),
        bt = (b.song.title || "").toLowerCase();
      if (at !== bt) return at < bt ? -1 : 1;
      const ai = String(a.song.id ?? ""),
        bi = String(b.song.id ?? "");
      if (ai !== bi) return ai < bi ? -1 : 1;
      return a.i - b.i;
    });
    return indexed.map((x: any) => x.song).slice(0, MAX_SONGS);
  }, [remoteSongs]);

  const topPicks = useMemo(() => {
    type Ranked = { song: any; score: number };
    const ranked: Ranked[] = [];
    for (const s of remoteSongs) {
      if (!s.artwork) continue;
      const count = playCounts[s.id] ?? 0;
      const rIdx = recentItems.findIndex((x) => x.k === "s" && x.id === s.id);
      const isNowPlaying = currentPlayingId === s.id ? 1 : 0;
      const recencyBonus = rIdx === -1 ? 0 : Math.max(0, 50 - rIdx * 5);
      const score = isNowPlaying * 1000 + recencyBonus + count * 2;
      if (score <= 0) continue;
      ranked.push({ song: s, score });
    }
    ranked.sort((a, b) => b.score - a.score);
    return ranked.slice(0, TOP_TOTAL).map((x) => x.song);
  }, [remoteSongs, playCounts, recentItems, currentPlayingId, isPlaying]);

  const replayTopMusic = useMemo(() => {
    return remoteSongs
      .filter((song: any) => !!song.artwork)
      .map((song: any) => ({ song, count: playCounts[song.id] ?? 0 }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10)
      .map((item) => item.song);
  }, [remoteSongs, playCounts]);

  const topArtists = useMemo(() => {
    const counts: Record<string, number> = {};
    remoteSongs.forEach((song: any) => {
      const count = playCounts[song.id] ?? 0;
      if (count > 0 && song.artist && song.artist !== UNKNOWN_ARTIST)
        counts[song.artist] = (counts[song.artist] || 0) + count;
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name]) => name);
  }, [remoteSongs, playCounts]);

  // 👈 MODIFIED: Added Radio to recentlyPlayed
  const recentlyPlayed = useMemo(() => {
    const out: any[] = [];
    
    // 1. Active radio, or the last one played (keeps a slot reserved for it)
    const station = radioStation ?? lastRadio;
    const limit = station ? MAX_RECENT_PLAYED - 1 : MAX_RECENT_PLAYED;

    // 2. Map the rest of the songs and videos
    for (const it of recentItems) {
      if (it.k === "s") {
      const song = allSongById[String(it.id)];
        if (song) {
  out.push({ kind: "song", key: "s-" + it.id, data: song });
}
      } else {
        const video = VIDEO_BY_ID[it.id];
        if (video) out.push({ kind: "video", key: "v-" + it.id, data: video });
      }
      if (out.length >= limit) break;
    }

    // 3. Radio goes first while active, otherwise right after the latest item
    if (station) {
      const at = radioStation ? 0 : Math.min(1, out.length);
      out.splice(at, 0, { kind: "radio", key: "radio-1", data: station });
    }
    return out;
}, [recentItems, allSongById, radioStation, lastRadio]);

  const playFrom = async (list: any[], song: any) => {
    const index = list.findIndex((s: any) => s.id === song.id);
    if (index < 0) {
      showToast("Song unavailable — scan again");
      return;
    }
    const playable = list.map((s: any) => ({
      ...s,
      artworkUri: s.artwork,
      cover: s.artwork,
    }));
    try {
      await loadAndPlay(playable, index);
    } catch {
      showToast("Playback failed");
    }
  };

  const playRandom = useCallback(async () => {
    if (remoteSongs.length === 0) {
      showToast("No remote songs found");
      return;
    }
    const shuffled = remoteSongs.slice();
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const playable = shuffled.map((s: any) => ({
      ...s,
      artworkUri: s.artwork,
      cover: s.artwork,
    }));
    try {
      await loadAndPlay(playable, 0);
    } catch {
      showToast("Playback failed");
    }
  }, [remoteSongs, loadAndPlay]);

  const openFavourites = useCallback(() => {
    nav.navigate("FavouriteSongs");
  }, [nav]);
  const openEssentials = useCallback(() => {
    nav.navigate("YourEssentials");
  }, [nav]);

 const openAlbum = useCallback(
  (pick: any) => {
    const real = hasRealAlbum(pick);
    const albumName = real
      ? String(pick.album).trim()
      : String(pick.title || "").trim();

    if (!albumName) {
      showToast("Album info unavailable");
      return;
    }

    // All songs (local + remote), not just remote
    let sameAlbum = real
      ? libSongs.filter(
          (s: any) =>
            hasRealAlbum(s) &&
            String(s.album).trim().toLowerCase() === albumName.toLowerCase(),
        )
      : [];

    // Always make sure the tapped song is in the list
    if (!sameAlbum.some((s: any) => String(s.id) === String(pick.id))) {
      sameAlbum = [pick, ...sameAlbum];
    }

    const storeAlbumArtist =
      sameAlbum.find((s: any) => s.albumArtist)?.albumArtist ?? "";

    const catalogAlbum = REMOTE_ALBUMS.find(
      (a) =>
        (real &&
          String(a.name).trim().toLowerCase() === albumName.toLowerCase()) ||
        a.songs.some(
          (r) =>
            String(r.id) === String(pick.id) ||
            String(r.numericId) === String(pick.id),
        ),
    );

    const albumArtist =
      resolveArtistName({
        taggedAlbumArtist: pick.albumArtist,
        storeAlbumArtist,
        catalogAlbumArtist: (catalogAlbum as any)?.artist,
        taggedArtist: pick.artist,
        storeArtist: sameAlbum.find((s: any) => s.artist)?.artist,
      }) || UNKNOWN_ARTIST;

    const albumSongs = sameAlbum.map((s: any) => ({ ...s, albumArtist }));
    const songIds = albumSongs.map((s: any) => s.id).filter(Boolean);

    nav.navigate("AlbumDetails", {
      albumName,
      albumArtist,
      songIds,
      songs: albumSongs,
      artwork: pick.artwork ?? undefined,
    });
  },
  [libSongs, nav],
);

  const scrollY = useRef(new Animated.Value(0)).current;
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
        useNativeDriver: true,
      }),
    [scrollY],
  );
  const scrollRef = useRef<any>(null);
useScrollToTop(scrollRef);
  const videoH = SONG_CARD;

  const { width: winW } = useWindowDimensions();
  const topCardW = Math.min(TOP_CARD_W, winW - 40);
  const topCardImgH = topCardW;
  const topCardH = topCardImgH + TOP_INFO_H;

 const showLoading = !appReady || scanning;
  const showRecent = !showLoading && recentlyPlayed.length > 0;
const moreLike = useMemo(() => {
  const keyOf = (s: any) =>
    hasRealAlbum(s)
      ? "a:" + String(s.album).trim().toLowerCase()
      : "s:" + String(s.id);

  // Seed = most played album/song
  const plays = new Map<string, { plays: number; song: any }>();
  libSongs.forEach((s: any) => {
    const c = playCounts[s.id] ?? 0;
    if (c <= 0) return;
    const k = keyOf(s);
    const cur = plays.get(k);
    if (!cur) plays.set(k, { plays: c, song: s });
    else {
      cur.plays += c;
      if (!cur.song.artwork && s.artwork) cur.song = s;
    }
  });

  let seedSong: any = null;
  let best = 0;
  plays.forEach((v) => {
    if (v.plays > best) {
      best = v.plays;
      seedSong = v.song;
    }
  });

  // Fallback: most recently played song
  if (!seedSong) {
    for (const it of recentItems) {
      if (it.k !== "s") continue;
      const s = allSongById[String(it.id)];
      if (s) {
        seedSong = s;
        break;
      }
    }
  }

  return seedSong ? { seed: seedSong } : null;
}, [libSongs, playCounts, recentItems, allSongById]);
  const showMoreLike = !showLoading && !!moreLike;
  const newReleases = useMemo(() => {
    const seen = new Set<string>();
    const items: { song: any; year: number; ts: number; i: number }[] = [];

    remoteSongs.forEach((s: any, i: number) => {
      const key = String(s.album || "")
        .trim()
        .toLowerCase();
      if (!key || seen.has(key) || !s.artwork) return;
      seen.add(key);

      const cat: any = REMOTE_ALBUMS.find(
        (a) => String(a.name).trim().toLowerCase() === key,
      );
      const year = parseInt(String(cat?.year ?? s.year ?? ""), 10) || 0;

      items.push({ song: s, year, ts: getTimestamp(s), i });
    });

    items.sort((a, b) => b.year - a.year || b.ts - a.ts || a.i - b.i);
    return items.slice(0, MAX_SONGS).map((x) => x.song);
  }, [remoteSongs]);

  const showNewReleases = !showLoading && newReleases.length > 0;

  const topScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const topDragging = useRef(false);
  const [shuffleSeed, setShuffleSeed] = useState<number>(() =>
    Math.floor(Math.random() * 1e9),
  );

  useEffect(() => {
    if (!isFocused) return;
    const t = setInterval(() => {
      if (topDragging.current) return;
      setShuffleSeed(Math.floor(Math.random() * 1e9));
      topScrollRef.current?.scrollTo({ x: 0, y: 0, animated: true });
    }, SHUFFLE_EVERY_MS);
    return () => clearInterval(t);
  }, [isFocused]);

  const deck = useMemo<DeckItem[]>(() => {
    const baseDeck: DeckItem[] = [];
  {
  const used = new Set<string>();
      const topTier: DeckItem[] = [],
        fillTier: DeckItem[] = [];
      const push = (arr: DeckItem[], song: any) => {
        if (!song) return;
        const id = song.id || song._id;
        if (!id || used.has(id) || !song.artwork) return;
        used.add(id);
        arr.push({ kind: "song", key: "p-" + id, song });
      };
      if (currentPlayingId) push(topTier, songById[currentPlayingId]);
      topPicks.forEach((song) => push(topTier, song));
      recentSongs.forEach((song) => push(fillTier, song));
      remoteSongs.forEach((song) => push(fillTier, song));
      const orderedSongs = [
        ...topTier,
        ...seededShuffle(fillTier, shuffleSeed),
      ];
      const songLimit = Math.max(0, TOP_TOTAL - 2 - (favCount > 0 ? 1 : 0));
      baseDeck.push(...orderedSongs.slice(0, songLimit));
    }
    if (favCount > 0) baseDeck.push({ kind: "fav", key: "fav" });
    const random = mulberry32(shuffleSeed ^ 0x45a12);
    const randomIndex = (max: number) => Math.floor(random() * (max + 1));
    const getUpCard: DeckItem = { kind: "getup", key: "getup" };
    const essentialsCard: DeckItem = { kind: "essentials", key: "essentials" };
    baseDeck.splice(randomIndex(baseDeck.length), 0, getUpCard);
    baseDeck.splice(randomIndex(baseDeck.length), 0, essentialsCard);
    return baseDeck.slice(0, TOP_TOTAL);
  }, [
    favCount,
    showLoading,
    topPicks,
    recentSongs,
    remoteSongs,
    shuffleSeed,
    currentPlayingId,
    songById,
  ]);
// URLs that must be loaded before the loader goes away
const preloadUris = useMemo(() => {
  const out: string[] = [];
  const add = (u: any) => {
    if (typeof u === "string" && /^(https?:|file:|content:)/.test(u) && !out.includes(u)) {
      out.push(u);
    }
  };
  deck.forEach((d) => d.kind === "song" && add(d.song.artwork));
  recentlyPlayed.slice(0, 6).forEach((it: any) => {
    if (it.kind === "song") add(it.data.artwork);
    else if (it.kind === "video") add(it.data.thumbnail);
  });
  newReleases.slice(0, 6).forEach((s: any) => add(s.artwork));
  if (moreLike) add(moreLike.seed.artwork);
  return out.slice(0, 16);
}, [deck, recentlyPlayed, newReleases, moreLike]);

// Hide the loader once data + images are ready
useEffect(() => {
  if (appReady || !userLoaded || songs.length === 0) return;
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  Promise.all(preloadUris.map((u) => Image.prefetch(u).catch(() => false))).then(() => {
    if (cancelled) return;
    const wait = Math.max(0, MIN_LOADER_MS - (Date.now() - mountedAt.current));
    timer = setTimeout(() => !cancelled && setAppReady(true), wait);
  });

  return () => {
    cancelled = true;
    if (timer) clearTimeout(timer);
  };
}, [appReady, userLoaded, songs.length, preloadUris]);

// Safety: never keep the loader forever (e.g. empty library, slow network)
useEffect(() => {
  const t = setTimeout(() => setAppReady(true), MAX_LOADER_MS);
  return () => clearTimeout(t);
}, []);
  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);

    try {
      setShuffleSeed(Math.floor(Math.random() * 1e9));
      topScrollRef.current?.scrollTo({ x: 0, y: 0, animated: false });
      showToast("Refreshed");
    } catch (e) {
      showToast("Could not refresh");
    } finally {
      if (mounted.current) setRefreshing(false);
    }
  }, [refreshing, scanAll]);

  const renderReplayRow = () => {
    const now = new Date();
    const currentMonth = now.toLocaleString("en-US", { month: "long" });
    const currentYear = now.getFullYear().toString().slice(-2);

    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.replayContainer}
      >
        <TouchableOpacity
          activeOpacity={0.9}
          style={styles.replayCard}
          onPress={() => nav.navigate("ReplayScreen")}
        >
          <LinearGradient
            colors={["#FFB91F", "#FF7043", "#F9B923", "#B8DCC4"]}
            locations={[0, 0.45, 0.75, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.replayGradient}
          >
            <View>
              <Text style={styles.replayYour}>Your</Text>
              <Text style={styles.replayMainTitle}>
                {currentMonth}
                {"\n"}Replay
              </Text>
              <Text style={styles.replaySubtitle}>is here.</Text>
            </View>
            <View>
              <Text style={styles.replayBottomTitle}>Replay Monthly</Text>
              <Text style={styles.replayDescription}>
                Revisit the artists, songs and albums that defined your month.
              </Text>
            </View>
          </LinearGradient>
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.9} style={styles.replayCard}>
          <LinearGradient
            colors={["#FF9D00", "#FF302D", "#FFB000"]}
            locations={[0, 0.52, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.replayGradient}
          >
            <LinearGradient
              colors={["rgba(0,0,0,0.4)", "rgba(0,0,0,0)"]}
              style={[StyleSheet.absoluteFill, { height: "40%" }]}
              pointerEvents="none"
            />
            <View>
              <Text style={styles.replaySecondTitle}>Replay</Text>
              <Text style={styles.replayYear}>'{currentYear}</Text>
            </View>
            <View>
              {topArtists.length > 0 ? (
                <>
                  <Text
                    numberOfLines={2}
                    ellipsizeMode="clip"
                    style={styles.replayDescription}
                  >
                    {topArtists.join(", ")}
                  </Text>
                  <Text style={styles.replayDescription}>and more</Text>
                </>
              ) : (
                <Text style={styles.replayDescription}>
                  Your top songs, artists and albums
                </Text>
              )}
            </View>
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
    );
  };

  const renderAlbumRow = (list: any[]) => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.hList}
    >
      {list.map((song: any) => (
        <TouchableOpacity
          key={`ml-${song.id}`}
          activeOpacity={0.8}
          style={{ width: SONG_CARD, marginRight: CARD_GAP }}
          onPress={() => openAlbum(song)}
        >
          <Image
            source={song.artwork ? { uri: song.artwork } : MUSIC_DEFAULT_PNG}
            style={styles.songArt}
            resizeMode="cover"
            fadeDuration={0}
          />
          <Text numberOfLines={1} style={styles.cardTitle}>
            {song.album}
          </Text>
          <Text numberOfLines={1} style={styles.cardSub}>
            {song.artist}
          </Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

  // 👈 MODIFIED: Added "radio" kind case
  const renderRecentRow = (items: any[]) => {
    const songList = items.filter((x) => x.kind === "song").map((x) => x.data);
    const videoList = items
      .filter((x) => x.kind === "video")
      .map((x) => x.data);

    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.hList}
      >
        {items.map((item: any) => {
    if (item.kind === "radio") {
  const station = item.data;

  return (
    <TouchableOpacity
      key={item.key}
      activeOpacity={0.8}
      style={{ width: SONG_CARD, marginRight: CARD_GAP }}
      onPress={async () => {
        if (radioStation?.stationuuid === station.stationuuid) {
          await toggleRadioPlayback();
        } else {
          await startRadioStation(station);
        }
      }}
    >
      <Image
        source={RADIO_IMAGE}
        style={styles.songArt}
        resizeMode="cover"
        fadeDuration={0}
      />

      <Text numberOfLines={1} style={styles.cardTitle}>
        Rushi Music 1
      </Text>

      <Text numberOfLines={1} style={styles.cardSub}>
        Radio Station
      </Text>
    </TouchableOpacity>
  );
}

          if (item.kind === "song") {
            const song = item.data;
            return (
              <TouchableOpacity
                key={item.key}
                activeOpacity={0.8}
                style={{ width: SONG_CARD, marginRight: CARD_GAP }}
                onPress={() => playFrom(songList, song)}
              >
                <Image
                  source={
                    song.artwork ? { uri: song.artwork } : MUSIC_DEFAULT_PNG
                  }
                  style={styles.songArt}
                  resizeMode="cover"
                  fadeDuration={0}
                />
                <Text numberOfLines={1} style={styles.cardTitle}>
                  {song.title}
                </Text>
                <Text numberOfLines={1} style={styles.cardSub}>
                  {song.artist}
                </Text>
              </TouchableOpacity>
            );
          }

          const v = item.data;
          return (
            <TouchableOpacity
              key={item.key}
              activeOpacity={0.8}
              style={{ width: VIDEO_CARD_W, marginRight: CARD_GAP }}
              onPress={() => {
                playQueue(
                  videoList,
                  videoList.findIndex((x: any) => x.id === v.id),
                );
                setTimeout(() => recordVideoPlay(v.id), 0);
              }}
            >
              <View
                style={[
                  styles.videoThumbWrap,
                  { width: VIDEO_CARD_W, height: videoH },
                ]}
              >
                <Image
                  source={
                    v.thumbnail ? { uri: v.thumbnail } : MUSIC_DEFAULT_PNG
                  }
                  style={styles.thumb}
                  resizeMode="stretch"
                  fadeDuration={0}
                />
                <View style={styles.videoBadge}>
                  <Text style={styles.videoBadgeText}>▶ Video</Text>
                </View>
              </View>
              <Text numberOfLines={1} style={styles.cardTitle}>
                {v.title}
              </Text>
              <Text numberOfLines={1} style={styles.cardSub}>
                {v.artist}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    );
  };

  const renderNewReleasesRow = (list: any[]) => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.hList}
    >
      {list.map((song: any) => (
        <TouchableOpacity
          key={`nr-${song.id}`}
          activeOpacity={0.8}
          style={{ width: SONG_CARD, marginRight: CARD_GAP }}
          onPress={() => openAlbum(song)}
        >
          <Image
            source={song.artwork ? { uri: song.artwork } : MUSIC_DEFAULT_PNG}
            style={styles.songArt}
            resizeMode="cover"
            fadeDuration={0}
          />
          <Text numberOfLines={1} style={styles.cardTitle}>
            {song.album || song.title}
          </Text>
          <Text numberOfLines={1} style={styles.cardSub}>
            {song.artist}
          </Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

  const renderDeckItem = (item: DeckItem, idx: number) => {
    switch (item.kind) {
      case "getup":
        return (
          <GetUpVideoCard
            key={item.key}
            width={topCardW}
            height={topCardH}
            styles={styles}
            onPress={playRandom}
          />
        );
      case "essentials":
        return (
          <YourEssentialsCard
            key={item.key}
            width={topCardW}
            height={topCardH}
            styles={styles}
            onPress={openEssentials}
          />
        );
      case "fav":
        return (
          <FavouriteCard
            key={item.key}
            width={topCardW}
            height={topCardH}
            styles={styles}
            onPress={openFavourites}
          />
        );
      default:
        return (
          <TopPickCard
            key={item.key}
            pick={item.song}
            index={idx}
            width={topCardW}
            height={topCardH}
            imgH={topCardImgH}
            styles={styles}
            onPress={() => openAlbum(item.song)}
          />
        );
    }
  };

  return (
    <View style={styles.container}>
      <Header scrollY={scrollY} />
      <Animated.ScrollView
        ref={scrollRef} 
        contentContainerStyle={[
          styles.content,
          { paddingTop: 75 + insets.top },
        ]}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={{ opacity: showLoading ? 0 : 1 }}
        pointerEvents={showLoading ? "none" : "auto"}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
            progressBackgroundColor={COLORS.surface}
            progressViewOffset={75 + insets.top}
          />
        }
      >
        <View style={styles.topPickSection}>
          <View style={styles.topPickHeader}>
            <Text style={styles.sectionTitle}>Top Picks for You</Text>
          </View>
          <ScrollView
            ref={topScrollRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.topPicksScroll}
            onScrollBeginDrag={() => {
              topDragging.current = true;
            }}
            onScrollEndDrag={() => {
              setTimeout(() => {
                topDragging.current = false;
              }, 4000);
            }}
          >
            {deck.map((item, idx) => renderDeckItem(item, idx))}
          </ScrollView>
        </View>

        <View style={styles.body}>
          {showRecent && (
            <>
              <TouchableOpacity
                style={[styles.sectionHeader, { marginTop: 20 }]}
                onPress={() => nav.navigate("Queue")}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.sectionTitle}>Recently Played</Text>
                <View style={styles.chevron}>
                  <ChevronRightIcon size={20} color={COLORS.textSecondary} />
                </View>
              </TouchableOpacity>
              {renderRecentRow(recentlyPlayed)}
            </>
          )}
        {showMoreLike && moreLike && (
  <TouchableOpacity
    style={styles.moreLikeHeader}
    activeOpacity={0.7}
    onPress={() => openAlbum(moreLike.seed)}
  >
    <Image
      source={
        moreLike.seed.artwork
          ? { uri: moreLike.seed.artwork }
          : MUSIC_DEFAULT_PNG
      }
      style={styles.moreLikeArt}
      resizeMode="cover"
      fadeDuration={0}
    />
    <View style={styles.moreLikeTextWrap}>
      <Text style={styles.moreLikeLabel}>More Like</Text>
      <View style={styles.moreLikeTitleRow}>
        <Text
          numberOfLines={2}
          style={[styles.moreLikeTitle, { flexShrink: 1 }]}
        >
          {albumOrSongLabel(moreLike.seed)}
        </Text>
        <ChevronRightIcon size={20} color={COLORS.textSecondary} />
      </View>
    </View>
  </TouchableOpacity>
)}
          {showNewReleases && (
            <>
              <TouchableOpacity
                style={[styles.sectionHeader, { marginTop: 28 }]}
                onPress={() => nav.navigate("Albums")}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.sectionTitle}>New Releases for You</Text>
                <View style={styles.chevron}>
                  <ChevronRightIcon size={20} color={COLORS.textSecondary} />
                </View>
              </TouchableOpacity>
              {renderNewReleasesRow(newReleases)}
            </>
          )}
          {replayTopMusic.length > 0 && (
            <>
              <TouchableOpacity
                style={[styles.sectionHeader, { marginTop: 28 }]}
                activeOpacity={0.7}
              >
                <Text style={styles.sectionTitle}>Replay: Your Top Music</Text>
              </TouchableOpacity>
              {renderReplayRow()}
            </>
          )}

          <View style={{ height: 180 }} />
        </View>
      </Animated.ScrollView>
{showLoading && (
  <View
    pointerEvents="auto"
    style={[
      StyleSheet.absoluteFill,
      { backgroundColor: COLORS.background, zIndex: 9998, elevation: 9998 },
    ]}
  />
)}
<ScreenLoader visible={showLoading} />
      <TopStatusGlass />
    </View>
  );
}

const createStyles = (COLORS: any) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    replayContainer: { paddingHorizontal: 20, gap: 18, paddingBottom: 10 },
    replayCard: {
      width: 240,
      height: 300,
      borderRadius: 15,
      overflow: "hidden",
    },
    replayGradient: {
      flex: 1,
      padding: 20,
      justifyContent: "space-between",
      position: "relative",
    },
    replayYour: { color: "#FFF36A", fontSize: 28, fontWeight: "500" },
    replayMainTitle: {
      color: "#FFFFFF",
      fontSize: 27,
      fontWeight: "700",
      lineHeight: 30,
    },
    replaySubtitle: { color: "#FFD0C5", fontSize: 26, fontWeight: "500" },
    replayBottomTitle: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
    replayDescription: {
      color: "#FFFFFF",
      fontSize: 13,
      lineHeight: 17,
      marginTop: 3,
    },
    replaySecondTitle: {
      color: "#FFFFFF",
      fontSize: 32,
      fontWeight: "500",
      marginTop: 5,
    },
    replayYear: {
      color: "#FFFFFF",
      fontSize: 100,
      marginTop: 25,
      fontWeight: "700",
      lineHeight: 110,
    },
    content: { paddingTop: 105 },
    body: { paddingTop: 0 },
    topPickSection: { marginTop: 8 },
    topPickHeader: { paddingHorizontal: 20, marginBottom: 12 },
    topPicksScroll: {
      paddingLeft: 20,
      paddingRight: 20,
      paddingTop: 2,
      paddingBottom: 18,
    },
    sectionHeader: {
      flexDirection: "row",
      alignSelf: "flex-start",
      alignItems: "center",
      minHeight: 26,
      marginBottom: 12,
      paddingHorizontal: 20,
    },
    chevron: { marginLeft: 4, marginTop: 2 },
    sectionTitle: {
      color: COLORS.text,
      fontSize: SECTION_TITLE_SIZE,
      lineHeight: 26,
      fontWeight: "700",
      letterSpacing: -0.3,
      fontFamily: FONT,
    },
    hList: { paddingLeft: 20, paddingRight: 20 },
    topCardShadow: {
      borderRadius: 18,
      backgroundColor: COLORS.surface,
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: TOP_SHADOW_OPACITY,
      shadowRadius: TOP_SHADOW_RADIUS,
      elevation: 12,
    },
    topCard: {
      borderRadius: 15,
      overflow: "hidden",
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderColor: "rgba(255,255,255,0.18)",
    },
    topLabel: {
      color: "rgba(255,255,255,0.72)",
      marginBottom: 2,
      fontSize: 11,
      fontWeight: "600",
      letterSpacing: 0.4,
      fontFamily: FONT,
    },
    topInfo: {
      minHeight: TOP_INFO_H,
      paddingHorizontal: 16,
      paddingTop: 2,
      paddingBottom: 10,
    },
    topName: {
      color: "#ffffff",
      fontSize: 14,
      lineHeight: 17,
      fontWeight: "800",
      fontFamily: FONT,
      marginTop: 2,
      textShadowColor: "rgba(0,0,0,0.35)",
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    topMovieName: {
      color: "rgba(255,255,255,0.75)",
      fontSize: 14,
      lineHeight: 17,
      fontWeight: "400",
      fontFamily: FONT,
      marginTop: 2,
    },
    cardBottomText: {
      position: "absolute",
      left: 16,
      right: 16,
      bottom: 14,
      alignItems: "flex-start",
    },
    favDesc: {
      color: "rgba(255,255,255,0.85)",
      fontSize: 12,
      lineHeight: 16,
      fontWeight: "500",
      fontFamily: FONT,
      marginTop: 4,
    },
    favIconWrap: {
      position: "absolute",
      top: 16,
      left: 0,
      right: 0,
      alignItems: "center",
    },
    noArtWrap: {
      position: "absolute",
      top: 16,
      left: 0,
      right: 0,
      alignItems: "center",
    },
    getUpCenter: {
      ...StyleSheet.absoluteFill,
      alignItems: "center",
      justifyContent: "center",
    },
    getUpText: {
      color: "#ffffff",
      fontSize: 40,
      fontWeight: "800",
      fontFamily: FONT,
      letterSpacing: -0.3,
    },
    getUpDescWrap: { position: "absolute", left: 0, right: 0, bottom: 0 },
    getUpDescInner: {
      paddingHorizontal: GETUP_PAD,
      paddingTop: 8,
      paddingBottom: 12,
    },
    getUpMeasure: {
      position: "absolute",
      left: GETUP_PAD,
      right: GETUP_PAD,
      top: 0,
      opacity: 0,
    },
    getUpDesc: {
      color: "rgb(255, 255, 255)",
      fontSize: 13,
      lineHeight: 19,
      fontWeight: "500",
      fontFamily: FONT,
    },
    getUpMore: {
      color: "#ffffff",
      fontSize: 14,
      lineHeight: 19,
      fontWeight: "500",
      fontFamily: FONT,
    },
    pressOverlay: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: "hsla(0, 0%, 0%, 0.23)",
      borderRadius: 15,
    },
    songArt: {
      width: SONG_CARD,
      height: SONG_CARD,
      borderRadius: 10,
      backgroundColor: COLORS.surface,
      borderWidth: 0.5,
      borderColor: COLORS.border,
    },
    videoThumbWrap: {
      borderRadius: 10,
      overflow: "hidden",
      backgroundColor: COLORS.surface,
      borderWidth: 0.5,
      borderColor: COLORS.border,
    },
    thumb: { width: "100%", height: "100%" },
    videoBadge: {
      position: "absolute",
      top: 6,
      right: 6,
      backgroundColor: "rgba(0,0,0,0.6)",
      borderRadius: 8,
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    videoBadgeText: {
      color: "#fff",
      fontSize: 10,
      fontWeight: "700",
      fontFamily: FONT,
    },
    cardTitle: {
      color: COLORS.text,
      fontSize: 14,
      fontWeight: "700",
      marginTop: 8,
      fontFamily: FONT,
    },
    cardSub: {
      color: COLORS.textSecondary,
      fontSize: 12,
      marginTop: 2,
      fontFamily: FONT,
    },
    moreLikeHeader: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 20,
      marginTop: 28,
      marginBottom: 14,
    },
    moreLikeArt: {
      width: 50,
      height: 50,
      borderRadius: 6,
      backgroundColor: COLORS.surface,
      borderWidth: 0.5,
      borderColor: COLORS.border,
    },
    moreLikeTextWrap: { flex: 1, marginLeft: 16 },
    moreLikeLabel: {
      color: COLORS.textSecondary,
      fontSize: 14,
      fontFamily: FONT,
    },
    moreLikeTitleRow: { flexDirection: "row", alignItems: "center" },
    moreLikeTitle: {
      color: COLORS.text,
      fontSize: 20,
      lineHeight: 26,
      fontWeight: "700",
      letterSpacing: -0.3,
      fontFamily: FONT,
    },
    moreLikeChevron: {
      color: COLORS.textSecondary,
      fontSize: 24,
      fontWeight: "700",
    },
    empty: {
      color: COLORS.textSecondary,
      fontSize: 15,
      paddingVertical: 24,
      paddingHorizontal: 20,
      fontFamily: FONT,
    },
  });