// src/components/AlbumDetails.tsx
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  Modal,
  Pressable,
  ScrollView,
  Animated,
  Easing,
  Platform,
  TextInput,
  KeyboardAvoidingView,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import Svg, { Path, Defs, LinearGradient, Stop, Rect } from "react-native-svg";
import { BlurView, BlurTargetView } from "expo-blur";
import { getColors } from "react-native-image-colors";
import type { ComponentRef } from "react";
import SparkleOverlay from "../Player/SparkleOverlay";
// -- Components ----------------------------------------------
import { ScreenLoader } from "../../Loader";
// -- Hooks + store -------------------------------------------
import { useTheme } from "../../../core/hooks/useTheme";
import { useMediaStore } from "../../../core/stores/mediaStore";
import { usePlayerStore } from "../../../core/stores/playerStore";
import { useAudioPlayer } from "../../../core/hooks/useAudioPlayer";
import { useArtworkCache } from "../../../core/hooks/useArtworkCache";
import { showToast } from "../../../core/utils/toast";
import {
  PlayIcon,
  ShuffleIcon,
  PinSongIcon,
  SkipNextIcon,
} from "../../../icons/Icons";
import {
  getCachedTags,
  getCachedArtwork,
  hasCachedTags,
  readAndCacheTags,
  setCachedArtwork,
} from "../../../core/services/audioTags/tagService";
import { readGenreYear } from "../../../core/services/audioTags/readGenreYear";

// -- Share helpers -------------------------------------------
import { shareAlbum, shareSong } from "../../../core/utils/shareUrl";
import { REMOTE_ALBUMS } from "../../../core/services/api/remoteAlbums";
import { useCatalogVersion } from "../../../core/services/api/catalogEvents";
import {
  ensureCatalogLoaded,
  isCatalogLoaded,
} from "../../../core/services/api/remoteCatalog";

const FONT = "sans-serif";
const MUSIC_DEFAULT_PNG = require("../../../../assets/images/musicdefault.png");
const LOSSLESS_ICON = require("../../../../assets/icons/lossless-icon.png");
const DIGITAL_MASTER_ICON = require("../../../../assets/icons/digitalmaster.png");
const MORE_ICON = require("../../../../assets/apple/moreicon.png");
const BACK_ICON = require("../../../../assets/icons/backicon.png");
const CREATE_PLAYLIST_ICON = require("../../../../assets/icons/createplaylisticona.png");

const PINNED_FILE = (FileSystem.documentDirectory ?? "") + "pinned_songs.json";
const STORAGE_PLAYLISTS = "@library_playlists";
// Same key the Library page uses for its pinned section (map of song id -> true)
const STORAGE_PINNED_SONGS = "@library_pinned_songs";

const UNKNOWN_ALBUM = "Untitled Album";
const UNKNOWN_ARTIST = "various artists.";

const MIN_BOOT_LOADER_MS = 320;
const MAX_TAG_WAIT_MS = 3000;
const MAX_COLOR_WAIT_MS = 1500;
const EMPTY_SONGS: any[] = [];
const EMPTY_FAVS: Record<string, boolean> = {};

const HEADER_SCROLL_DISTANCE = 180;
const HEADER_CONTENT_H = 44;

const IS_ANDROID = Platform.OS === "android";

const HAIRLINE = StyleSheet.hairlineWidth;

// -- Song row sizing -----------------------------------------
const ROW_HEIGHT = 45; // title only
const ROW_HEIGHT_ARTIST = 57; // title + artist
const SEP_LEFT = 45;

const ShareSvg = ({
  color = "#fff",
  size = 18,
}: {
  color?: string;
  size?: number;
}) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92 1.61 0 2.92-1.31 2.92-2.92s-1.31-2.92-2.92-2.92z"
      fill={color}
    />
  </Svg>
);

// ============================================================
//  LIVE ALBUM HERO  (single-song albums with livePreview: true)
//  - backImage : background (forest etc.)
//  - frontImage: transparent PNG/WebP cutout (characters + title)
//  Back zooms in while front zooms out, smoothly, in a loop.
// ============================================================
//  LIVE ALBUM HERO  (single-song albums with livePreview: true)
//  - backImage  : background (forest etc.)          â€” zooms IN
//  - middleImage: mid layer (characters/foreground) â€” subtle drift
//  - frontImage : transparent PNG/WebP cutout       â€” zooms OUT
const LiveAlbumHero = React.memo(function LiveAlbumHero({
  backImage,
  middleImage,
  frontImage,
  bgColor,
  sparkle = true,
  sparkleCount = 20,
}: {
  backImage: string;
  middleImage?: string;
  frontImage: string;
  bgColor: string;
  sparkle?: boolean;
  sparkleCount?: number;
}) {
  const { width } = useWindowDimensions();
  const height = Math.round(width * 1.12);

  const t = useRef(new Animated.Value(0)).current;
  const enter = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(enter, {
      toValue: 1,
      duration: 800,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, {
          toValue: 1,
          duration: 6000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(t, {
          toValue: 0,
          duration: 6000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, enter]);

  const backScale = t.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.12],
  });
  const midScale = t.interpolate({
    inputRange: [0, 1],
    outputRange: [1.03, 1.0],
  });
  const frontLoopScale = t.interpolate({
    inputRange: [0, 1],
    outputRange: [1.06, 1],
  });
  const frontEnterScale = enter.interpolate({
    inputRange: [0, 1],
    outputRange: [0.9, 1],
  });
  const frontScale = Animated.multiply(frontLoopScale, frontEnterScale);

  return (
    <View
      style={{ width, height, overflow: "hidden", backgroundColor: bgColor }}
    >
      {/* 1. BACK */}
      <Animated.Image
        source={{ uri: backImage }}
        resizeMode="cover"
        fadeDuration={0}
        style={[StyleSheet.absoluteFill, { transform: [{ scale: backScale }] }]}
      />

      {/* 2. MIDDLE */}
      {middleImage ? (
        <Animated.Image
          source={{ uri: middleImage }}
          resizeMode="cover"
          fadeDuration={0}
          style={[
            StyleSheet.absoluteFill,
            { opacity: enter, transform: [{ scale: midScale }] },
          ]}
        />
      ) : null}

      {/* 3. FRONT */}
      {/* <Animated.Image
        source={{ uri: frontImage }}
        resizeMode="cover"
        fadeDuration={0}
        style={[
          StyleSheet.absoluteFill,
          { opacity: enter, transform: [{ scale: frontScale }] },
        ]}
      /> */}

      {/* 4. SPARKLES â€” on top of all artwork layers */}
      {sparkle ? (
        <SparkleOverlay
          width={width}
          height={height}
          count={sparkleCount}
          seed={11}
        />
      ) : null}

      {/* top shade */}
      <Svg
        width={width}
        height={110}
        style={{ position: "absolute", top: 0 }}
        pointerEvents="none"
      >
        <Defs>
          <LinearGradient id="topShade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000" stopOpacity={0.4} />
            <Stop offset="1" stopColor="#000" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width={width} height={110} fill="url(#topShade)" />
      </Svg>

      {/* bottom fade */}
      <Svg
        width={width}
        height={height * 0.4}
        style={{ position: "absolute", bottom: 0 }}
        pointerEvents="none"
      >
        <Defs>
          <LinearGradient id="bottomFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={bgColor} stopOpacity={0} />
            <Stop offset="1" stopColor={bgColor} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect
          x="0"
          y="0"
          width={width}
          height={height * 0.4}
          fill="url(#bottomFade)"
        />
      </Svg>
    </View>
  );
});

// -- Small stroke icon used by the album options sheet -------
const GLYPH_STAR =
  "m12 17.328-5.403 3.286a.75.75 0 0 1-1.12-.813l1.456-6.155-4.796-4.123a.75.75 0 0 1 .428-1.316l6.303-.517 2.44-5.835a.75.75 0 0 1 1.384 0l2.44 5.835 6.303.517a.75.75 0 0 1 .427 1.316l-4.795 4.123 1.456 6.155a.75.75 0 0 1-1.12.813L12 17.328z";
const GLYPH_PLUS = "M12 5v14M5 12h14";

const Glyph = ({
  d,
  color,
  size = 20,
  filled = false,
}: {
  d: string;
  color: string;
  size?: number;
  filled?: boolean;
}) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d={d}
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill={filled ? color : "none"}
    />
  </Svg>
);

// -- Album storage helpers -----------------------------------
const songIdOf = (s: any): string => String(s?.id || s?._id || "");

const readPinnedMap = async (): Promise<Record<string, boolean>> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_PINNED_SONGS);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
};

const writePinnedMap = (map: Record<string, boolean>) =>
  AsyncStorage.setItem(STORAGE_PINNED_SONGS, JSON.stringify(map));

// -- Header round icon button (solid #232220 background) ------
const HEADER_BTN_BG = "rgba(35, 34, 32, 0.55)"; // #232220 at 55% opacity
const HEADER_BTN_BLUR = 100; // blur strength (0-100)

const HeaderIconBtn = ({
  icon,
  iconStyle,
  onPress,
}: {
  icon: any;
  iconStyle?: any;
  onPress?: () => void;
}) => {
  const flat: any = StyleSheet.flatten(iconStyle) ?? {};
  const size: number = flat.width ?? 18;
  const tint: string = flat.tintColor ?? "#ffffff";
  const Icon = icon;
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={styles.headerBtn}
    >
      <BlurView
        intensity={HEADER_BTN_BLUR}
        tint="dark"
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View
        style={[StyleSheet.absoluteFill, { backgroundColor: HEADER_BTN_BG }]}
        pointerEvents="none"
      />
      {typeof icon === "function" ? (
        <Icon size={size} color={tint} />
      ) : (
        <Image
          source={icon}
          style={{ width: size, height: flat.height ?? size, tintColor: tint }}
          resizeMode="contain"
          fadeDuration={0}
        />
      )}
    </TouchableOpacity>
  );
};

const cleanName = (raw?: string | null, fallback = ""): string => {
  if (!raw) return fallback;
  const s = String(raw)
    .replace(
      /[\(\[\{<]\s*(from|original|lyrics?|official|video|audio|full|song|music)\b[^\)\]\}>]*[\)\]\}>]/gi,
      " ",
    )
    .replace(/[\(\[\{<]/g, " ")
    .replace(/[\)\]\}>]/g, " ")
    .replace(/\bwww\.[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi, " ")
    .replace(
      /\b[a-z0-9-]+\.(?:com|net|org|in|co|se|pk|info|me|cc|xyz|live|fm|io|app|tv|club|site|online)\b/gi,
      " ",
    )
    .replace(/[\s_\-\u2013\u2014\u2022\u00B7|:@~]+/g, " ")
    .trim();
  return s || fallback;
};

const isUnknownArtist = (a?: string | null): boolean => {
  if (!a) return true;
  return /^<?\s*unknown(\s+artist)?\s*>?$/i.test(a.trim());
};

const syncArtwork = (
  song: any,
  artworkMap: Record<string, string>,
): string | undefined =>
  song?.artwork ??
  song?.artworkUri ??
  song?.cover ??
  getCachedArtwork(song.id) ??
  artworkMap[song.id];

const formatLongDate = (ts: number): string => {
  const d = new Date(ts);
  const day = d.getDate();
  const month = d.toLocaleDateString("en-US", { month: "short" });
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
};

const formatDurationMinutes = (totalSec: number): string => {
  if (!totalSec || totalSec <= 0) return "";
  const mins = Math.ceil(totalSec / 60);
  if (mins < 1) return "less than 1 minute";
  return `${mins} minute${mins === 1 ? "" : "s"}`;
};

const norm = (v: any): string =>
  String(v ?? "")
    .trim()
    .toLowerCase();

const isRemoteUri = (s: any): boolean =>
  typeof s?.uri === "string" &&
  (s.uri.startsWith("http://") || s.uri.startsWith("https://"));

// A file on the phone (never match these against the online catalog)
const isLocalSong = (s: any): boolean =>
  /^(file:|content:|\/)/i.test(String(s?.uri ?? s?.path ?? s?.url ?? ""));

// -- Colour helpers ------------------------------------------
const hexToRgb = (hex: string): { r: number; g: number; b: number } | null => {
  let h = String(hex ?? "")
    .trim()
    .replace("#", "");
  if (h.length === 3) {
    h = h
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (h.length < 6) return null;
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return null;
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
};

/** Darken the picked colour so white text always stays readable. */
const toBackgroundColor = (hex?: string | null): string | null => {
  if (!hex) return null;
  const rgb = hexToRgb(hex);
  if (!rgb) return null;

  const lum = (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255;
  const MAX_LUM = 0.3;
  const factor = (lum > MAX_LUM ? MAX_LUM / lum : 1) * 0.85;

  const r = Math.round(rgb.r * factor);
  const g = Math.round(rgb.g * factor);
  const b = Math.round(rgb.b * factor);
  return `rgb(${r}, ${g}, ${b})`;
};

const pickColorFromResult = (res: any): string | undefined => {
  if (!res) return undefined;
  if (res.platform === "android") {
    return res.dominant ?? res.vibrant ?? res.average ?? res.darkVibrant;
  }
  if (res.platform === "ios") {
    return res.background ?? res.text ?? res.secondary;
  }
  return res.dominant ?? res.vibrant;
};

const catalogAlbumOfSong = (s: any) =>
  REMOTE_ALBUMS.find((a) =>
    a.songs.some(
      (r) =>
        String(r.id) === String(s?.id) || String(r.numericId) === String(s?.id),
    ),
  );

const findCatalogAlbum = (albumName: string, songIds?: string[]) => {
  if (songIds && songIds.length > 0) {
    const set = new Set(songIds.map(String));
    const hit = REMOTE_ALBUMS.find((a) =>
      a.songs.some(
        (s) => set.has(String(s.id)) || set.has(String(s.numericId)),
      ),
    );
    if (hit) return hit;
  }

  const n = norm(albumName);
  const byName = REMOTE_ALBUMS.find(
    (a) =>
      norm(a.name) === n ||
      String(a.id) === String(albumName) ||
      String(a.numericId) === String(albumName),
  );
  if (byName) return byName;

  const bySongAlbum = REMOTE_ALBUMS.find((a) =>
    a.songs.some((s) => norm(s.album) === n),
  );
  if (bySongAlbum) return bySongAlbum;

  if (n) {
    const byContains = REMOTE_ALBUMS.find(
      (a) => norm(a.name).includes(n) || n.includes(norm(a.name)),
    );
    if (byContains) return byContains;
  }

  return undefined;
};

const albumKeyOf = (s: any): string => {
  const raw = isRemoteUri(s)
    ? (catalogAlbumOfSong(s)?.name ?? s.album)
    : (getCachedTags(s.id)?.album ?? s.album);
  return cleanName(raw, UNKNOWN_ALBUM).toLowerCase();
};

export default function AlbumDetailsScreen() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const insets = useSafeAreaInsets();
  const theme = useTheme();

  const mounted = useRef(true);

  const catalogVersion = useCatalogVersion();
  const didStartCatalogRef = useRef(false);
  const [catalogReady, setCatalogReady] = useState(isCatalogLoaded());
  useEffect(() => {
    if (catalogReady) return;
    if (didStartCatalogRef.current) return;
    didStartCatalogRef.current = true;

    let cancelled = false;
    ensureCatalogLoaded().finally(() => {
      if (!cancelled && mounted.current) setCatalogReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [catalogReady]);

  const blurTargetRef = useRef<ComponentRef<typeof View>>(null);
  const songListRef = useRef<any>(null);

  const albumName: string = route.params?.albumName ?? UNKNOWN_ALBUM;
  const routeSongIds: string[] | undefined = route.params?.songIds;
  const routeArtwork: string | undefined = route.params?.artwork;

  const selectedSongId = String(route.params?.selectedSongId ?? "");
  const selectedSongNumericId = String(
    route.params?.selectedSongNumericId ?? "",
  );
  const songs = useMediaStore((s) => s.songs ?? EMPTY_SONGS);
  const favorites = useMediaStore((s) => s.favoritesSong ?? EMPTY_FAVS);
  const { loadAndPlay } = useAudioPlayer();
  const { artworkMap } = useArtworkCache(songs);
  const currentTrack = usePlayerStore((s) => s.currentTrack);

  const [selectedSong, setSelectedSong] = useState<any>(null);
  const [addToMode, setAddToMode] = useState(false);
  const [playlists, setPlaylists] = useState<any[]>([]);
  const [pinnedIds, setPinnedIds] = useState<Record<string, boolean>>({});
  const pinnedLoaded = useRef(false);

  const { height: winH } = useWindowDimensions();

  // -- Album options sheet (top-right ••• button) --
  const [albumMenuVisible, setAlbumMenuVisible] = useState(false);
  const [albumMenuMode, setAlbumMenuMode] = useState<
    "main" | "playlists" | "create"
  >("main");
  const [albumPlaylists, setAlbumPlaylists] = useState<any[]>([]);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [albumPinned, setAlbumPinned] = useState(false);

  const [tagVersion, setTagVersion] = useState(0);
  const requestedRef = useRef<Set<string>>(new Set());

  const [bootMinDone, setBootMinDone] = useState(false);
  const [tagsLoaded, setTagsLoaded] = useState(false);

  // -- Album colour (picked from artwork) --
  const [bgColor, setBgColor] = useState<string | null>(null);
  const [colorReady, setColorReady] = useState(false);

  const scrollY = useRef(new Animated.Value(0)).current;
  const blurOpacity = scrollY.interpolate({
    inputRange: [0, 120],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
// Image moves up slower than the list (parallax)
const heroTranslateY = scrollY.interpolate({
  inputRange: [0, 300],
  outputRange: [0, 150], // 0.5x of scroll, so the image moves at half speed
  extrapolateLeft: "clamp",
  extrapolateRight: "extend",
});

// Blur fades in 0 -> 20px while scrolling up, and back out when scrolling down
const heroBlurOpacity = scrollY.interpolate({
  inputRange: [0, HEADER_SCROLL_DISTANCE],
  outputRange: [0, 1],
  extrapolate: "clamp",
});
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
        useNativeDriver: true,
      }),
    [scrollY],
  );

  useEffect(() => {
    if (MIN_BOOT_LOADER_MS <= 0) {
      setBootMinDone(true);
      return;
    }
    const t = setTimeout(() => setBootMinDone(true), MIN_BOOT_LOADER_MS);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    Object.keys(artworkMap).forEach((id) => {
      const uri = artworkMap[id];
      if (uri) setCachedArtwork(id, uri);
    });
  }, [artworkMap]);

  const albumSongs = useMemo(() => {
    const routeIdSet = new Set((routeSongIds ?? []).map(String));
    const picked = songs.filter((s: any) => routeIdSet.has(String(s.id)));
    const isLocalAlbum = picked.length > 0 && picked.every(isLocalSong);
    const catalog = isLocalAlbum
      ? undefined
      : findCatalogAlbum(albumName, routeSongIds);
    const target = cleanName(
      catalog?.name ?? albumName,
      UNKNOWN_ALBUM,
    ).toLowerCase();
    const isUnknownTarget = target === UNKNOWN_ALBUM.toLowerCase();
    let list: any[];

    if (routeSongIds && routeSongIds.length > 0) {
      const idSet = new Set(routeSongIds);
      list = songs.filter((s: any) => idSet.has(s.id));

      if (!isUnknownTarget) {
        list = list.filter(
          // local songs were already grouped by the Albums screen
          (s: any) =>
            isLocalSong(s) || !hasCachedTags(s.id) || albumKeyOf(s) === target,
        );
      }

      if (list.length === 0 && catalog) {
        list = catalog.songs.filter(
          (cs: any) =>
            idSet.has(String(cs.id)) || idSet.has(String(cs.numericId)),
        );
      }
    } else if (catalog) {
      list = [...catalog.songs];
    } else {
      list = songs.filter((s: any) => albumKeyOf(s) === target);
    }

    const sorted = [...list].sort((a: any, b: any) =>
      (a.title ?? "").localeCompare(b.title ?? "", undefined, {
        sensitivity: "base",
      }),
    );
    const seen = new Set<string>();
    const deduped = sorted.filter((s: any) => {
      const idKey = String(s.id ?? "").trim();
      const numKey = String(s.numericId ?? "").trim();
      const uriKey = String(s.uri ?? s.url ?? s.audioUrl ?? "").trim();
      const titleKey = String(s.title ?? "")
        .trim()
        .toLowerCase();

      // two different local files may share a title ("Track 01")
      const keys = [
        idKey,
        numKey,
        uriKey,
        isLocalSong(s) ? "" : titleKey,
      ].filter(Boolean);

      if (keys.some((k) => seen.has(k))) return false;

      keys.forEach((k) => seen.add(k));
      return true;
    });

    return deduped;
  }, [
    routeSongIds,
    songs,
    albumName,
    tagVersion,
    artworkMap,
    catalogVersion,
    catalogReady,
  ]);

  const catalogAlbum = useMemo(
    () =>
      albumSongs.length > 0 && albumSongs.every(isLocalSong)
        ? undefined
        : findCatalogAlbum(
            albumName,
            routeSongIds ?? albumSongs.map((s: any) => s.id),
          ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [albumName, routeSongIds, albumSongs, catalogVersion, catalogReady],
  );

  // -- Live preview: only for single-song albums with both images --
  // -- Live preview: only for single-song albums with both images --
  const liveBackImage: string | undefined = (catalogAlbum as any)?.backImage;
  const liveMiddleImage: string | undefined = (catalogAlbum as any)
    ?.middleImage;
  const liveFrontImage: string | undefined = (catalogAlbum as any)?.frontImage;
  const liveEnabled =
    !!(catalogAlbum as any)?.livePreview &&
    !!liveBackImage &&
    !!liveFrontImage &&
    albumSongs.length === 1;

  // Sparkle config (defaults: on, 20 dots). Driven by the album JSON.
  const liveSparkle = (catalogAlbum as any)?.sparkle !== false;
  const liveSparkleCount = Number((catalogAlbum as any)?.sparkleCount) || 20;
  // -- For single-song album, use the frontImage as the overlay image --
  const singleSongOverlayImage = liveEnabled ? liveFrontImage : undefined;

  const selectedSongIndex = useMemo(() => {
    if (!selectedSongId && !selectedSongNumericId) return -1;

    return albumSongs.findIndex((song: any) => {
      const songId = String(song.id ?? "");
      const numericId = String(song.numericId ?? "");

      return (
        songId === selectedSongId ||
        songId === selectedSongNumericId ||
        numericId === selectedSongId ||
        numericId === selectedSongNumericId
      );
    });
  }, [albumSongs, selectedSongId, selectedSongNumericId]);

  useEffect(() => {
    if (albumSongs.length === 0) {
      setTagsLoaded(true);
      return;
    }

    const missing = albumSongs.filter(
      (s: any) =>
        !isRemoteUri(s) &&
        !hasCachedTags(s.id) &&
        !requestedRef.current.has(s.id),
    );

    // Nothing to read: do NOT bump tagVersion (this was the infinite loop)
    if (missing.length === 0) {
      setTagsLoaded(true);
      return;
    }

    missing.forEach((s) => requestedRef.current.add(s.id));

    let cancelled = false;
    (async () => {
      for (const s of missing) {
        if (cancelled || !mounted.current) return;
        const uri = (s as any).uri ?? (s as any).path;
        if (uri) {
          try {
            await readAndCacheTags(s.id, uri);
          } catch {}
        }
      }
      if (!cancelled && mounted.current) {
        setTagVersion((v) => v + 1); // only when tags were actually read
        setTagsLoaded(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [albumSongs]);
  // Online songs: read their file tags in the background for genre / year
  const remoteTagTried = useRef<Set<string>>(new Set());
  useEffect(() => {
    const pending = albumSongs
      .filter(
        (s: any) =>
          isRemoteUri(s) &&
          !hasCachedTags(s.id) &&
          !remoteTagTried.current.has(String(s.id)),
      )
      .slice(0, 3);
    if (pending.length === 0 || remoteTagTried.current.size >= 3) return;
    pending.forEach((s: any) => remoteTagTried.current.add(String(s.id)));

    (async () => {
      for (const s of pending as any[]) {
        try {
          await readAndCacheTags(s.id, s.uri);
        } catch {}
      }
      if (mounted.current) setTagVersion((v) => v + 1);
    })();
  }, [albumSongs]);

  useEffect(() => {
    if (tagsLoaded) return;
    const t = setTimeout(() => {
      if (mounted.current) setTagsLoaded(true);
    }, MAX_TAG_WAIT_MS);
    return () => clearTimeout(t);
  }, [tagsLoaded]);

  const displayTitle = (song: any): string => {
    const isRemote = isRemoteUri(song);

    if (isRemote) {
      return cleanName(song.title) || "Unknown";
    }

    const fromCache = getCachedTags(song.id)?.title;
    if (fromCache && String(fromCache).trim()) return cleanName(fromCache);
    if (song.title && String(song.title).trim()) return cleanName(song.title);
    const fromFile = song.filename
      ? String(song.filename).replace(/\.[^/.]+$/, "")
      : "";
    return cleanName(fromFile) || "Unknown";
  };
  const displayArtist = (song: any): string => {
    // Single song album: hide artist name
    if (albumSongs.length === 1) return "";

    const remoteSong = isRemoteUri(song);
    const tags = getCachedTags(song.id);

    // 1. First priority: Song Artist
    const songArtist = remoteSong
      ? (song?.artist ?? tags?.artist)
      : (tags?.artist ?? song?.artist);

    const cleanedSongArtist = cleanName(songArtist, "");

    if (cleanedSongArtist && !isUnknownArtist(cleanedSongArtist)) {
      return cleanedSongArtist;
    }

    // 2. Fallback: Album Artist
    const albumArtist =
      song?.albumArtist ??
      tags?.albumArtist ??
      song?.album?.artist ??
      song?.album?.albumArtist;

    const cleanedAlbumArtist = cleanName(albumArtist, "");

    if (cleanedAlbumArtist && !isUnknownArtist(cleanedAlbumArtist)) {
      return cleanedAlbumArtist;
    }

    return "";
  };
  const albumArtwork = useMemo(() => {
    if (routeArtwork) return routeArtwork;
    if (catalogAlbum?.artwork) return catalogAlbum.artwork;
    for (const s of albumSongs as any[]) {
      const a = syncArtwork(s, artworkMap);
      if (a) return a;
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    routeArtwork,
    albumSongs,
    artworkMap,
    catalogAlbum,
    catalogVersion,
    catalogReady,
  ]);

  // -- Pick dominant colour from album artwork --
  useEffect(() => {
    if (!albumArtwork) {
      setBgColor(null);
      setColorReady(true);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      if (!cancelled && mounted.current) setColorReady(true);
    }, MAX_COLOR_WAIT_MS);

    (async () => {
      try {
        const res = await getColors(albumArtwork, {
          fallback: "#1c1c1e",
          cache: true,
          key: albumArtwork,
          quality: "low",
          pixelSpacing: 5,
        });
        if (cancelled || !mounted.current) return;
        const picked = toBackgroundColor(pickColorFromResult(res));
        setBgColor(picked);
      } catch {
        if (!cancelled && mounted.current) setBgColor(null);
      } finally {
        clearTimeout(timer);
        if (!cancelled && mounted.current) setColorReady(true);
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [albumArtwork]);

  const screenBg = bgColor ?? theme.background;

  const withArt = useCallback(
    (song: any) => {
      const art = syncArtwork(song, artworkMap) ?? albumArtwork;
      return art ? { ...song, artwork: art } : song;
    },
    [artworkMap, albumArtwork],
  );

  const playableSongs = useMemo(
    () => albumSongs.map((s: any) => withArt(s)),
    [albumSongs, withArt],
  );

  const ON_BG_TEXT = "#ffffff";
  const ON_BG_SUB = "rgba(255,255,255,0.6)";
  const ON_BG_DIVIDER = "rgba(255,255,255,0.16)";

  const textColor = ON_BG_TEXT;
  const subTextColor = ON_BG_SUB;
  const accentColor = theme.iconsColour;
  const lineColor = ON_BG_DIVIDER;

  const circleBg = "rgba(255,255,255,0.15)";

  // Local songs: read genre / year from inside the files
  const [fileMeta, setFileMeta] = useState({ genre: "", year: "" });
  const localFiles = albumSongs
    .filter(isLocalSong)
    .slice(0, 5)
    .map((s: any) => String(s.uri ?? s.path))
    .join("\n");

  useEffect(() => {
    setFileMeta({ genre: "", year: "" });
    if (!localFiles) return;
    let cancelled = false;
    (async () => {
      let genre = "";
      let year = "";
      for (const uri of localFiles.split("\n")) {
        const found = await readGenreYear(uri);
        if (cancelled) return;
        genre = genre || found.genre;
        year = year || found.year;
        if (genre && year) break;
      }
      setFileMeta({ genre, year });
    })();
    return () => {
      cancelled = true;
    };
  }, [localFiles]);

  // Real values only: catalog first, then song tags. Empty if unknown.
  const albumGenre = useMemo(() => {
    const fromCatalog = String((catalogAlbum as any)?.genre ?? "").trim();
    if (fromCatalog) return fromCatalog;
    for (const s of albumSongs as any[]) {
      const tags: any = getCachedTags(s.id);
      const raw = tags?.genre ?? s.genre;
      const g = String((Array.isArray(raw) ? raw[0] : raw) ?? "").trim();
      // skip bare ID3 genre numbers such as "(13)"
      if (g && !/^\(?\d+\)?$/.test(g)) return g;
    }
    return fileMeta.genre;
  }, [
    catalogAlbum,
    albumSongs,
    tagVersion,
    catalogVersion,
    catalogReady,
    fileMeta,
  ]);

  const isDigitalMaster = useMemo(() => {
    return !!catalogAlbum?.digitalMaster;
  }, [catalogAlbum, catalogVersion, catalogReady]);

  const albumYear = useMemo(() => {
    if ((catalogAlbum as any)?.year) return String((catalogAlbum as any).year);
    for (const s of albumSongs as any[]) {
      const tags: any = getCachedTags(s.id);
      const raw = tags?.year ?? tags?.date ?? s.year;
      const m = raw ? String(raw).match(/(19|20)\d{2}/) : null;
      if (m) return m[0];
    }
    return fileMeta.year;
  }, [
    catalogAlbum,
    albumSongs,
    tagVersion,
    catalogVersion,
    catalogReady,
    fileMeta,
  ]);

  const albumArtist = useMemo(() => {
    if (catalogAlbum?.artist?.trim()) {
      return catalogAlbum.artist.trim();
    }

    for (const s of albumSongs as any[]) {
      const raw = getCachedTags(s.id)?.artist;
      const c = cleanName(raw, "");

      if (c && !isUnknownArtist(c)) return c;
    }

    for (const s of albumSongs as any[]) {
      const c = cleanName(s.artist, "");
      if (c && !isUnknownArtist(c)) return c;
    }

    return UNKNOWN_ARTIST;
  }, [catalogAlbum, albumSongs, tagVersion, catalogVersion, catalogReady]);

  const displayAlbumName = useMemo(() => {
    let name = "";

    if (catalogAlbum?.name?.trim()) {
      name = catalogAlbum.name.trim();
    } else {
      const passed = cleanName(albumName, "");

      if (passed && passed.toLowerCase() !== UNKNOWN_ALBUM.toLowerCase()) {
        name = passed;
      } else {
        for (const s of albumSongs as any[]) {
          const raw = getCachedTags(s.id)?.album ?? s.album;
          const cleaned = cleanName(raw, "");

          if (
            cleaned &&
            cleaned.toLowerCase() !== UNKNOWN_ALBUM.toLowerCase()
          ) {
            name = cleaned;
            break;
          }
        }
      }
    }

    // Single song album
    if (albumSongs.length === 1) {
      if (!name) {
        name = displayTitle(albumSongs[0]);
      }

      if (!/\s-\sSingle$/i.test(name)) {
        name = `${name} - Single`;
      }
    }

    return name || UNKNOWN_ALBUM;
  }, [
    catalogAlbum,
    albumSongs,
    albumName,
    tagVersion,
    catalogVersion,
    catalogReady,
  ]);

  const albumTitleSize = useMemo(() => {
    const len = displayAlbumName.length;
    if (len > 80) return 15;
    if (len > 60) return 16;
    if (len > 40) return 18;
    return 20;
  }, [displayAlbumName]);

  const albumArtistSize = useMemo(() => {
    const len = albumArtist.length;
    if (len > 80) return 17;
    if (len > 60) return 18;
    if (len > 40) return 19;
    return 19;
  }, [albumArtist]);

  const albumDate = useMemo(() => {
    let newest = 0;
    for (const s of albumSongs as any[]) {
      const candidates = [
        s.dateAdded,
        s.createdAt,
        s.modificationTime,
        s.timestamp,
        s.addedAt,
      ];
      for (const c of candidates) {
        if (typeof c === "number" && Number.isFinite(c) && c > 0) {
          if (c > newest) newest = c;
        } else if (typeof c === "string") {
          const t = Date.parse(c);
          if (!isNaN(t) && t > newest) newest = t;
        }
      }
    }
    return newest || Date.now();
  }, [albumSongs]);

  const formattedDate = useMemo(() => formatLongDate(albumDate), [albumDate]);

  const totalDurationSec = useMemo(() => {
    let total = 0;
    for (const s of albumSongs as any[]) {
      let d = s.duration;
      if (typeof d === "string") d = Number(d);
      if (typeof d === "number" && Number.isFinite(d) && d > 0) {
        total += d > 36000 ? d / 1000 : d;
      }
    }
    return total;
  }, [albumSongs]);

  const songCountText = `${albumSongs.length} song${
    albumSongs.length === 1 ? "" : "s"
  }`;

  const footerCountLine = useMemo(() => {
    const dur = formatDurationMinutes(totalDurationSec);
    return dur ? `${songCountText}, ${dur}` : songCountText;
  }, [songCountText, totalDurationSec]);

  const playFrom = useCallback(
    async (index: number) => {
      if (playableSongs.length === 0) return;
      try {
        await loadAndPlay(playableSongs, index);
      } catch {
        showToast("Playback failed");
      }
    },
    [playableSongs, loadAndPlay],
  );

  const handlePlay = () => playFrom(0);

  const handleShuffle = () => {
    if (playableSongs.length === 0) return;
    const shuffled = [...playableSongs];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    loadAndPlay(shuffled, 0).catch(() => showToast("Playback failed"));
  };

  const handleShareAlbum = useCallback(async () => {
    try {
      const remote =
        catalogAlbum ??
        REMOTE_ALBUMS.find(
          (a) => a.name.toLowerCase() === displayAlbumName.toLowerCase(),
        );

      if (remote) {
        await shareAlbum(remote);
        return;
      }

      const firstSong = albumSongs[0];
      if (!firstSong) {
        showToast("Nothing to share yet");
        return;
      }

      await shareAlbum({
        id: firstSong.id,
        name: displayAlbumName,
        artist: albumArtist,
        artwork: albumArtwork ?? "",
        songs: albumSongs,
      });
    } catch (e) {
      console.warn("[AlbumDetails] share failed:", e);
      showToast("Could not share album");
    }
  }, [displayAlbumName, albumArtist, albumSongs, albumArtwork, catalogAlbum]);

  const handleShareSong = useCallback(async (song: any) => {
    if (!song) return;
    try {
      const remote = REMOTE_ALBUMS.flatMap((a) => a.songs).find(
        (r) => r.id === song.id || r.numericId === song.id,
      );

      await shareSong(
        remote ?? {
          id: song.id,
          title: displayTitle(song),
          artist: displayArtist(song),
        },
      );
    } catch (e) {
      console.warn("[AlbumDetails] song share failed:", e);
      showToast("Could not share song");
    }
  }, []);

  // ============================================================
  //  ALBUM OPTIONS
  // ============================================================
  // Favourite = every song of this album is in the Favourite Songs list
  const albumFav =
    albumSongs.length > 0 &&
    albumSongs.every((s: any) => !!favorites[songIdOf(s)]);

  // Pinned = any song of this album is in the Library's pinned list
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const map = await readPinnedMap();
      if (cancelled) return;
      setAlbumPinned(albumSongs.some((s: any) => !!map[songIdOf(s)]));
    })();
    return () => {
      cancelled = true;
    };
  }, [albumSongs]);

  const openAlbumMenu = useCallback(() => {
    setAlbumMenuMode("main");
    setNewPlaylistName("");
    setAlbumMenuVisible(true);
  }, []);

  const closeAlbumMenu = useCallback(() => {
    setAlbumMenuVisible(false);
  }, []);

  // Pin Album -> shows in the pinned section at the top of the Library page
  const handlePinAlbum = async () => {
    closeAlbumMenu();
    try {
      const map = await readPinnedMap();
      const ids = albumSongs.map(songIdOf).filter(Boolean);

      if (ids.some((id) => map[id])) {
        ids.forEach((id) => delete map[id]);
        await writePinnedMap(map);
        setAlbumPinned(false);
        showToast("Album unpinned");
        return;
      }

      // The Library pins by song id and only knows songs from the media store
      const inStore = albumSongs.filter((s: any) =>
        songs.some((x: any) => songIdOf(x) === songIdOf(s)),
      );
      const rep =
        inStore.find((s: any) => syncArtwork(s, artworkMap)) ?? inStore[0];
      if (!rep) {
        showToast("Could not pin album");
        return;
      }

      map[songIdOf(rep)] = true;
      await writePinnedMap(map);
      setAlbumPinned(true);
      showToast("Album pinned to Library");
    } catch {
      showToast("Could not pin album");
    }
  };

  // Add to a Playlist -> existing playlists + create a new one
  const openAlbumPlaylists = async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_PLAYLISTS);
      const all = raw ? JSON.parse(raw) : [];
      setAlbumPlaylists(Array.isArray(all) ? all : []);
      setAlbumMenuMode("playlists");
    } catch {
      showToast("Could not load playlists");
    }
  };

  const mergeSongs = (existing: any[], incoming: any[]) => {
    const have = new Set(existing.map((s: any) => String(s.id)));
    return [...existing, ...incoming.filter((s: any) => !have.has(String(s.id)))];
  };

  const addAlbumToPlaylist = async (pl: any) => {
    if (playableSongs.length === 0) return;
    try {
      const raw = await AsyncStorage.getItem(STORAGE_PLAYLISTS);
      const parsed = raw ? JSON.parse(raw) : [];
      const all: any[] = Array.isArray(parsed) ? parsed : [];
      const updated = all.map((p: any) =>
        p.id === pl.id
          ? {
              ...p,
              songs: mergeSongs(p.songs ?? [], playableSongs),
              artwork: p.artwork ?? albumArtwork ?? null,
              updatedAt: Date.now(),
            }
          : p,
      );
      await AsyncStorage.setItem(STORAGE_PLAYLISTS, JSON.stringify(updated));
      showToast(`Added to "${pl.name}"`);
      closeAlbumMenu();
    } catch {
      showToast("Could not add to playlist");
    }
  };

  const createPlaylistWithAlbum = async () => {
    const name = newPlaylistName.trim();
    if (!name) {
      showToast("Enter a playlist name");
      return;
    }
    if (playableSongs.length === 0) return;
    try {
      const raw = await AsyncStorage.getItem(STORAGE_PLAYLISTS);
      const parsed = raw ? JSON.parse(raw) : [];
      const all: any[] = Array.isArray(parsed) ? parsed : [];
      if (all.some((p: any) => norm(p?.name) === norm(name))) {
        showToast("A playlist with this name already exists");
        return;
      }
      const now = Date.now();
      const created = {
        id: `pl_${now}`,
        name,
        songs: playableSongs,
        artwork: albumArtwork ?? null,
        createdAt: now,
        updatedAt: now,
      };
      await AsyncStorage.setItem(
        STORAGE_PLAYLISTS,
        JSON.stringify([...all, created]),
      );
      showToast(`Added to "${name}"`);
      closeAlbumMenu();
    } catch {
      showToast("Could not create playlist");
    }
  };

  // Play Next -> whole album goes right after the current song
  const handleAlbumPlayNext = () => {
    closeAlbumMenu();
    if (playableSongs.length === 0) return;
    const st: any = usePlayerStore.getState();

    if (!st.currentTrack) {
      playFrom(0);
      return;
    }
    const curId = String(st.currentTrack.id);
    const items = playableSongs.filter((s: any) => String(s.id) !== curId);
    if (items.length === 0) {
      showToast("Already playing");
      return;
    }
    if (typeof st.playNext === "function") {
      // reversed, so the album ends up in the right order
      [...items].reverse().forEach((s: any) => st.playNext(s));
      showToast("Album will play next");
      return;
    }
    if (Array.isArray(st.queue) && typeof st.setQueue === "function") {
      const ids = new Set(items.map((s: any) => String(s.id)));
      const without = st.queue.filter((q: any) => !ids.has(String(q.id)));
      const at = without.findIndex((q: any) => String(q.id) === curId);
      const next = [...without];
      next.splice(at + 1, 0, ...items);
      st.setQueue(next);
      showToast("Album will play next");
      return;
    }
    showToast("Could not queue album");
  };

  // Share Album (wait for the sheet to slide away first)
  const handleShareAlbumFromMenu = () => {
    closeAlbumMenu();
    setTimeout(() => {
      handleShareAlbum();
    }, 300);
  };

  // Favourite -> adds every song of this album to the Favourite Songs list
  // (or removes them all again when the whole album is already favourited)
  const handleFavouriteAlbum = () => {
    closeAlbumMenu();
    const ids = albumSongs.map(songIdOf).filter(Boolean);
    if (ids.length === 0) return;
    try {
      const st: any = useMediaStore.getState();
      const nextFav: Record<string, boolean> = { ...(st.favoritesSong || {}) };
      const removing = ids.every((id) => !!nextFav[id]);

      if (typeof st.toggleSongFavorite === "function") {
        ids.forEach((id) => {
          if (removing === !!nextFav[id]) st.toggleSongFavorite(id);
        });
      } else {
        ids.forEach((id) => {
          if (removing) delete nextFav[id];
          else nextFav[id] = true;
        });
        useMediaStore.setState({ favoritesSong: nextFav } as any);
      }
      showToast(removing ? "Removed from Favourites" : "Added to Favourites");
    } catch {
      showToast("Could not update Favourites");
    }
  };

  useEffect(() => {
    (async () => {
      try {
        const info = await FileSystem.getInfoAsync(PINNED_FILE);
        if (info.exists) {
          const raw = await FileSystem.readAsStringAsync(PINNED_FILE);
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            const map: Record<string, boolean> = {};
            arr.forEach((id: any) => {
              map[String(id)] = true;
            });
            setPinnedIds(map);
          }
        }
      } catch {
      } finally {
        pinnedLoaded.current = true;
      }
    })();
  }, []);

  useEffect(() => {
    if (!pinnedLoaded.current) return;
    FileSystem.writeAsStringAsync(
      PINNED_FILE,
      JSON.stringify(Object.keys(pinnedIds)),
    ).catch(() => {});
  }, [pinnedIds]);

  const togglePin = useCallback((song: any) => {
    setPinnedIds((prev) => {
      const next = { ...prev };
      if (next[song.id]) {
        delete next[song.id];
        showToast("Unpinned");
      } else {
        next[song.id] = true;
        showToast("Pinned to top");
      }
      return next;
    });
  }, []);

  const openAddTo = async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_PLAYLISTS);
      const all = raw ? JSON.parse(raw) : [];
      setPlaylists(Array.isArray(all) ? all : []);
      setAddToMode(true);
    } catch {
      showToast("Could not load playlists");
    }
  };

  const addToPlaylist = async (pl: any) => {
    if (!selectedSong) return;
    try {
      const raw = await AsyncStorage.getItem(STORAGE_PLAYLISTS);
      const all = raw ? JSON.parse(raw) : [];
      const updated = all.map((p: any) =>
        p.id === pl.id
          ? {
              ...p,
              songs: [...(p.songs ?? []), selectedSong],
              artwork:
                p.artwork ??
                (selectedSong as any).artwork ??
                albumArtwork ??
                null,
              updatedAt: Date.now(),
            }
          : p,
      );
      await AsyncStorage.setItem(STORAGE_PLAYLISTS, JSON.stringify(updated));
      showToast(`Added to "${pl.name}"`);
      setSelectedSong(null);
      setAddToMode(false);
    } catch {
      showToast("Could not add to playlist");
    }
  };

  const playNext = () => {
    if (!selectedSong) return;
    const st: any = usePlayerStore.getState();

    if (!st.currentTrack) {
      const i = albumSongs.findIndex((s: any) => s.id === selectedSong.id);
      if (i >= 0) playFrom(i);
      setSelectedSong(null);
      return;
    }
    if (st.currentTrack.id === selectedSong.id) {
      showToast("Already playing");
      setSelectedSong(null);
      return;
    }
    const withCover = withArt(selectedSong);
    if (typeof st.playNext === "function") {
      st.playNext(withCover);
      showToast("Will play next");
      setSelectedSong(null);
      return;
    }
    if (Array.isArray(st.queue) && typeof st.setQueue === "function") {
      const without = st.queue.filter((q: any) => q.id !== selectedSong.id);
      const at = without.findIndex((q: any) => q.id === st.currentTrack.id);
      const next = [...without];
      next.splice(at + 1, 0, withCover);
      st.setQueue(next);
      showToast("Will play next");
    }
    setSelectedSong(null);
  };

  useEffect(() => {
    if (!selectedSong) setAddToMode(false);
  }, [selectedSong]);

  const isRemoteSong = (song: any): boolean => {
    if (!song || isLocalSong(song)) return false;

    const songId = String(song.id ?? "");
    const songNumericId = String(song.numericId ?? "");
    const songUri = String(song.uri ?? song.url ?? song.audioUrl ?? "");

    return REMOTE_ALBUMS.some((album) =>
      album.songs.some(
        (remote) =>
          String(remote.id) === songId ||
          String(remote.numericId) === songId ||
          (!!songNumericId &&
            (String(remote.id) === songNumericId ||
              String(remote.numericId) === songNumericId)) ||
          (!!songUri && String(remote.uri) === songUri),
      ),
    );
  };

  const renderSong = ({ item, index }: { item: any; index: number }) => {
    const isFav = !!favorites[item.id];
    const isCurrent = String(currentTrack?.id) === String(item.id);
    const isSharedSelected = selectedSongIndex === index;
    const artist = displayArtist(item);

    return (
      <TouchableOpacity
        style={[
          styles.songRow,
          { height: artist ? ROW_HEIGHT_ARTIST : ROW_HEIGHT },
        ]}
        activeOpacity={0.7}
        onPress={() => playFrom(index)}
      >
        {isSharedSelected && (
          <View pointerEvents="none" style={styles.selectedSongBackground} />
        )}

        {/* Playing Dot - only when NOT favorite */}
        <View style={styles.dotCol}>
          {!isFav && isCurrent ? (
            <View
              style={[styles.playingDot, { backgroundColor: accentColor }]}
            />
          ) : null}
        </View>

        {/* Favorite Star - always visible when favorite */}
        <View style={styles.starCol}>
          {isFav ? (
            <Svg width={14} height={14} viewBox="0 0 24 24">
              <Path
                d="m12 17.328-5.403 3.286a.75.75 0 0 1-1.12-.813l1.456-6.155-4.796-4.123a.75.75 0 0 1 .428-1.316l6.303-.517 2.44-5.835a.75.75 0 0 1 1.384 0l2.44 5.835 6.303.517a.75.75 0 0 1 .427 1.316l-4.795 4.123 1.456 6.155a.75.75 0 0 1-1.12.813L12 17.328z"
                fill={accentColor}
              />
            </Svg>
          ) : null}
        </View>

        <Text style={[styles.count, { color: subTextColor }]}>{index + 1}</Text>

        <View style={styles.songInfo}>
          <Text
            numberOfLines={1}
            style={[
              styles.songTitle,
              {
                color: textColor,
              },
            ]}
          >
            {displayTitle(item)}
          </Text>

          {artist ? (
            <Text
              numberOfLines={1}
              style={[styles.songArtist, { color: subTextColor }]}
            >
              {artist}
            </Text>
          ) : null}
        </View>
        <TouchableOpacity
          onPress={() => setSelectedSong(item)}
          hitSlop={10}
          style={styles.dotsHit}
        >
          <Image
            source={MORE_ICON}
            style={[styles.dots, { tintColor: subTextColor }]}
            resizeMode="contain"
            fadeDuration={0}
          />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  const showLoading =
    !bootMinDone || !tagsLoaded || !catalogReady || !colorReady;

  useEffect(() => {
    if (showLoading || selectedSongIndex < 0) return;

    const timer = setTimeout(() => {
      songListRef.current?.scrollToIndex({
        index: selectedSongIndex,
        animated: true,
        viewPosition: 0.45,
      });
    }, 350);

    return () => clearTimeout(timer);
  }, [showLoading, selectedSongIndex]);

  const renderAlbumOption = (
    icon: React.ReactNode,
    label: string,
    onPress: () => void,
  ) => (
    <TouchableOpacity style={styles.option} onPress={onPress}>
      <View style={styles.optionRow}>
        {icon}
        <Text
          style={[styles.optionText, { color: theme.text, marginLeft: 12 }]}
        >
          {label}
        </Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: screenBg }]}>
      <BlurTargetView
        ref={blurTargetRef}
        style={StyleSheet.absoluteFill}
        collapsable={false}
      >
        {/* -- HEADER -- */}
        <View style={[styles.headerWrapper, { paddingTop: insets.top + 8 }]}>
          <View style={styles.headerContent}>
            <HeaderIconBtn
              icon={BACK_ICON}
              iconStyle={{ width: 16, height: 16 }}
              onPress={() => nav.goBack()}
            />

            <View style={styles.headerRight}>
              {albumSongs.length > 0 && albumSongs.every(isRemoteSong) && (
                <HeaderIconBtn
                      icon={ShareSvg}
                  iconStyle={{ width: 22, height: 22, tintColor: theme.text }}
                  onPress={handleShareAlbum}
                />
              )}
              <HeaderIconBtn
                  icon={MORE_ICON}
                iconStyle={{
                  width: 18,
                  height: 18,
                  tintColor: theme.iconsColour,
                }}
                onPress={openAlbumMenu}
              />
            </View>
          </View>
        </View>

        {/* -- SONG LIST -- */}
        <Animated.FlatList
          ref={songListRef}
          data={albumSongs}
          keyExtractor={(it: any) => `${it.id ?? ""}-${it.numericId ?? ""}`}
          renderItem={renderSong}
          initialNumToRender={12}
          maxToRenderPerBatch={8}
          updateCellsBatchingPeriod={40}
          windowSize={7}
          removeClippedSubviews={Platform.OS === "android"}
          style={{ opacity: showLoading ? 0 : 1 }}
          pointerEvents={showLoading ? "none" : "auto"}
          contentContainerStyle={{
            paddingBottom: 200,
            // live hero goes behind the header, so no top padding
            paddingTop: liveEnabled ? 0 : insets.top + HEADER_CONTENT_H + 20,
          }}
          showsVerticalScrollIndicator={false}
          onScroll={onScroll}
          onScrollToIndexFailed={(info) => {
            setTimeout(() => {
              songListRef.current?.scrollToOffset({
                offset: Math.max(0, info.averageItemLength * info.index),
                animated: true,
              });
            }, 400);
          }}
          scrollEventThrottle={16}
          ItemSeparatorComponent={() => (
            <View style={[styles.sep, { backgroundColor: lineColor }]} />
          )}
          ListHeaderComponent={
            <View>
              {liveEnabled ? (
                <LiveAlbumHero
                  backImage={liveBackImage as string}
                  middleImage={liveMiddleImage}
                  frontImage={liveFrontImage as string}
                  bgColor={screenBg}
                  sparkle={liveSparkle}
                  sparkleCount={liveSparkleCount}
                />
              ) : (
                <View style={styles.heroWrap}>
                  <Image
                    source={
                      albumArtwork ? { uri: albumArtwork } : MUSIC_DEFAULT_PNG
                    }
                    style={styles.hero}
                    fadeDuration={0}
                  />
                  <Animated.View
                    style={[
                      StyleSheet.absoluteFill,
                      {
                        opacity: blurOpacity,
                        borderRadius: 8,
                        overflow: "hidden",
                      },
                    ]}
                    pointerEvents="none"
                  >
                    <BlurView
                      intensity={50}
                      tint="dark"
                      style={StyleSheet.absoluteFill}
                    />
                  </Animated.View>
                </View>
              )}

              <View style={styles.titleWrap}>
                <Text
                  style={[
                    styles.title,
                    {
                      color: textColor,
                      fontSize: albumTitleSize,
                      lineHeight: Math.round(albumTitleSize * 1.25),
                    },
                  ]}
                >
                  {displayAlbumName}
                </Text>
              </View>

              <View style={styles.titleWrap}>
                <Text
                  numberOfLines={2}
                  style={[
                    styles.artist,
                    {
                      color: textColor,
                      fontSize: albumArtistSize,
                      lineHeight: Math.round(albumArtistSize * 1.3),
                    },
                  ]}
                >
                  {albumArtist}
                </Text>
              </View>

              {/* Genre â€¢ Year â€¢ Lossless */}
              <View style={styles.metaRow}>
                <Text
                  style={[styles.meta, { color: subTextColor }]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {[albumGenre, albumYear]
                    .filter(Boolean)
                    .map((v) => `${v} \u2022 `)
                    .join("")}
                </Text>
                <Image
                  source={LOSSLESS_ICON}
                  style={[styles.losslessIcon, { tintColor: subTextColor }]}
                  resizeMode="contain"
                />
                <Text style={[styles.meta, { color: subTextColor }]}>
                  {" Lossless"}
                </Text>
              </View>

              <View style={styles.controlsRow}>
                <TouchableOpacity
                  style={[styles.circleBtn, { backgroundColor: circleBg }]}
                  onPress={handleShuffle}
                  disabled={albumSongs.length === 0}
                >
                  <ShuffleIcon size={20} color={textColor} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.playBtn, { backgroundColor: "#FFFFFF" }]}
                  onPress={handlePlay}
                  disabled={albumSongs.length === 0}
                >
                  <PlayIcon size={19} color="#000000" />
                  <Text style={[styles.playText, { color: "#000000" }]}>
                    Play
                  </Text>
                </TouchableOpacity>

                {/* Download icon: display only, no action */}
                <View
                  style={[styles.circleBtn, { backgroundColor: circleBg }]}
                >
                  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                    <Path
                      d="M12 4v16M6 14l6 6 6-6"
                      stroke={textColor}
                      strokeWidth={2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                </View>
              </View>

              <View style={[styles.divider, { backgroundColor: lineColor }]} />
            </View>
          }
          ListFooterComponent={
            <View>
              <View style={[styles.divider, { backgroundColor: lineColor }]} />
              {isDigitalMaster ? (
                <View style={styles.footerMasterRow}>
                  <Image
                    source={DIGITAL_MASTER_ICON}
                    style={[
                      styles.footerMasterIcon,
                      { tintColor: subTextColor },
                    ]}
                    resizeMode="contain"
                  />
                  <Text
                    style={[styles.footerMasterText, { color: subTextColor }]}
                  >
                    Rushikesh Digital Master
                  </Text>
                </View>
              ) : null}
              <View style={styles.footerMeta}>
                <Text style={[styles.footerDate, { color: subTextColor }]}>
                  {formattedDate}
                </Text>
                <Text style={[styles.footerCount, { color: subTextColor }]}>
                  {footerCountLine}
                </Text>
              </View>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={[styles.emptyTitle, { color: textColor }]}>
                No songs in this album
              </Text>
              <Text style={[styles.emptyText, { color: subTextColor }]}>
                Songs tagged with this album will appear here.
              </Text>
            </View>
          }
        />

      </BlurTargetView>

      <ScreenLoader visible={showLoading} />

      {/* -- ALBUM OPTIONS (slides up from the bottom) -- */}
      <Modal
        visible={albumMenuVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={closeAlbumMenu}
      >
        <KeyboardAvoidingView
          style={styles.modalRoot}
          behavior={IS_ANDROID ? "height" : "padding"}
        >
          {/* transparent: no dark overlay, tap outside still closes */}
          <Pressable style={StyleSheet.absoluteFill} onPress={closeAlbumMenu} />
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: theme.surface,
                paddingBottom: insets.bottom + 12,
                borderTopColor: theme.border,
              },
            ]}
          >
            <View
              style={[styles.sheetHandle, { backgroundColor: theme.border }]}
            />

            <View style={styles.sheetHeader}>
              <Image
                source={
                  albumArtwork ? { uri: albumArtwork } : MUSIC_DEFAULT_PNG
                }
                style={styles.sheetArt}
                fadeDuration={0}
              />
              <View style={styles.sheetHeaderText}>
                <Text
                  style={[styles.sheetTitle, { color: theme.text }]}
                  numberOfLines={1}
                >
                  {displayAlbumName}
                </Text>
                <Text
                  style={[styles.sheetSub, { color: theme.textSecondary }]}
                  numberOfLines={1}
                >
                  {albumArtist}
                </Text>
              </View>
            </View>

            <View
              style={[styles.sheetDivider, { backgroundColor: theme.border }]}
            />

            {albumMenuMode === "main" ? (
              <ScrollView
                style={{ maxHeight: winH * 0.55 }}
                showsVerticalScrollIndicator={false}
              >
                {renderAlbumOption(
                  <PinSongIcon size={20} color={theme.iconsColour} />,
                  albumPinned ? "Unpin Album" : "Pin Album",
                  handlePinAlbum,
                )}
                {renderAlbumOption(
                  <Image
                    source={CREATE_PLAYLIST_ICON}
                    style={[styles.optionIcon, { tintColor: theme.iconsColour }]}
                    resizeMode="contain"
                    fadeDuration={0}
                  />,
                  "Add to a Playlist...",
                  openAlbumPlaylists,
                )}
                {renderAlbumOption(
                  <SkipNextIcon size={20} color={theme.iconsColour} />,
                  "Play Next",
                  handleAlbumPlayNext,
                )}
                {renderAlbumOption(
                  <ShareSvg size={20} color={theme.iconsColour} />,
                  "Share Album",
                  handleShareAlbumFromMenu,
                )}
                {renderAlbumOption(
                  <Glyph
                    d={GLYPH_STAR}
                    color={theme.iconsColour}
                    filled={albumFav}
                  />,
                  albumFav ? "Unfavourite" : "Favourite",
                  handleFavouriteAlbum,
                )}
              </ScrollView>
            ) : albumMenuMode === "playlists" ? (
              <View>
                <Text
                  style={[styles.subHeader, { color: theme.textSecondary }]}
                >
                  Add album to a playlist
                </Text>

                <ScrollView
                  style={{ maxHeight: winH * 0.4 }}
                  showsVerticalScrollIndicator={false}
                >
                  {renderAlbumOption(
                    <Glyph d={GLYPH_PLUS} color={theme.iconsColour} />,
                    "New Playlist",
                    () => setAlbumMenuMode("create"),
                  )}

                  {albumPlaylists.length === 0 ? (
                    <Text
                      style={[
                        styles.noPlaylists,
                        { color: theme.textSecondary },
                      ]}
                    >
                      No playlists yet
                    </Text>
                  ) : (
                    albumPlaylists.map((pl: any) => (
                      <TouchableOpacity
                        key={pl.id}
                        style={styles.option}
                        onPress={() => addAlbumToPlaylist(pl)}
                      >
                        <Text
                          style={[styles.optionText, { color: theme.text }]}
                          numberOfLines={1}
                        >
                          {`• ${pl.name}`}
                        </Text>
                      </TouchableOpacity>
                    ))
                  )}
                </ScrollView>

                <TouchableOpacity
                  style={styles.option}
                  onPress={() => setAlbumMenuMode("main")}
                >
                  <Text
                    style={[styles.optionText, { color: theme.textSecondary }]}
                  >
                    {"‹ Back"}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View>
                <Text
                  style={[styles.subHeader, { color: theme.textSecondary }]}
                >
                  Name your new playlist
                </Text>

                <TextInput
                  value={newPlaylistName}
                  onChangeText={setNewPlaylistName}
                  placeholder="Playlist name"
                  placeholderTextColor={theme.textSecondary}
                  autoFocus
                  maxLength={60}
                  returnKeyType="done"
                  onSubmitEditing={createPlaylistWithAlbum}
                  style={[
                    styles.nameInput,
                    { color: theme.text, borderColor: theme.border },
                  ]}
                />

                <TouchableOpacity
                  style={[
                    styles.createBtn,
                    {
                      backgroundColor: theme.text,
                      opacity: newPlaylistName.trim() ? 1 : 0.5,
                    },
                  ]}
                  onPress={createPlaylistWithAlbum}
                  disabled={!newPlaylistName.trim()}
                >
                  <Text style={[styles.createBtnText, { color: theme.surface }]}>
                    Create and add album
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.option}
                  onPress={() => setAlbumMenuMode("playlists")}
                >
                  <Text
                    style={[styles.optionText, { color: theme.textSecondary }]}
                  >
                    {"‹ Back"}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={!!selectedSong}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => {
          setSelectedSong(null);
          setAddToMode(false);
        }}
      >
        <View style={styles.modalRoot}>
          <Pressable
            style={styles.backdrop}
            onPress={() => {
              setSelectedSong(null);
              setAddToMode(false);
            }}
          />
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: theme.surface,
                paddingBottom: insets.bottom + 12,
                borderTopColor: theme.border,
              },
            ]}
          >
            <View
              style={[styles.sheetHandle, { backgroundColor: theme.border }]}
            />

            <View style={styles.sheetHeader}>
              <Image
                source={
                  albumArtwork ? { uri: albumArtwork } : MUSIC_DEFAULT_PNG
                }
                style={styles.sheetArt}
                fadeDuration={0}
              />
              <View style={styles.sheetHeaderText}>
                <Text
                  style={[styles.sheetTitle, { color: theme.text }]}
                  numberOfLines={1}
                >
                  {selectedSong ? displayTitle(selectedSong) : "Song options"}
                </Text>
                <Text
                  style={[styles.sheetSub, { color: theme.textSecondary }]}
                  numberOfLines={1}
                >
                  {selectedSong ? displayArtist(selectedSong) : UNKNOWN_ARTIST}
                </Text>
              </View>
            </View>

            <View
              style={[styles.sheetDivider, { backgroundColor: theme.border }]}
            />

            {!addToMode ? (
              <View>
                <TouchableOpacity
                  style={styles.option}
                  onPress={() => {
                    const s = selectedSong;
                    setSelectedSong(null);
                    if (s) togglePin(s);
                  }}
                >
                  <View style={styles.optionRow}>
                    <PinSongIcon size={20} color={theme.iconsColour} />
                    <Text
                      style={[
                        styles.optionText,
                        { color: theme.text, marginLeft: 12 },
                      ]}
                    >
                      {selectedSong && pinnedIds[selectedSong.id]
                        ? "Unpin Song"
                        : "Pin Song"}
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity style={styles.option} onPress={openAddTo}>
                  <View style={styles.optionRow}>
                    <Image
                      source={CREATE_PLAYLIST_ICON}
                      style={[
                        styles.optionIcon,
                        { tintColor: theme.iconsColour },
                      ]}
                      resizeMode="contain"
                      fadeDuration={0}
                    />
                    <Text
                      style={[
                        styles.optionText,
                        { color: theme.text, marginLeft: 12 },
                      ]}
                    >
                      Add to playlist
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity style={styles.option} onPress={playNext}>
                  <View style={styles.optionRow}>
                    <SkipNextIcon size={20} color={theme.iconsColour} />
                    <Text
                      style={[
                        styles.optionText,
                        { color: theme.text, marginLeft: 12 },
                      ]}
                    >
                      Play next
                    </Text>
                  </View>
                </TouchableOpacity>

                {isRemoteSong(selectedSong) && (
                  <TouchableOpacity
                    style={styles.option}
                    onPress={() => {
                      const s = selectedSong;
                      setSelectedSong(null);
                      if (s) handleShareSong(s);
                    }}
                  >
                    <View style={styles.optionRow}>
                      <ShareSvg size={20} color={theme.iconsColour} />
                      <Text
                        style={[
                          styles.optionText,
                          { color: theme.text, marginLeft: 12 },
                        ]}
                      >
                        Share song
                      </Text>
                    </View>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <View>
                <Text
                  style={[styles.subHeader, { color: theme.textSecondary }]}
                >
                  Choose a playlist
                </Text>

                <ScrollView style={{ maxHeight: 280 }}>
                  {playlists.length === 0 ? (
                    <Text
                      style={[
                        styles.noPlaylists,
                        { color: theme.textSecondary },
                      ]}
                    >
                      No playlists yet
                    </Text>
                  ) : (
                    playlists.map((pl) => (
                      <TouchableOpacity
                        key={pl.id}
                        style={styles.option}
                        onPress={() => addToPlaylist(pl)}
                      >
                        <Text
                          style={[styles.optionText, { color: theme.text }]}
                          numberOfLines={1}
                        >
                          {`\u2022 ${pl.name}`}
                        </Text>
                      </TouchableOpacity>
                    ))
                  )}
                </ScrollView>

                <TouchableOpacity
                  style={styles.option}
                  onPress={() => setAddToMode(false)}
                >
                  <Text
                    style={[styles.optionText, { color: theme.textSecondary }]}
                  >
                    {"\u2039 Back"}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity
              style={[styles.cancel, { borderTopColor: theme.border }]}
              onPress={() => {
                setSelectedSong(null);
                setAddToMode(false);
              }}
            >
              <Text style={[styles.cancelText, { color: theme.textSecondary }]}>
                Cancel
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  headerWrapper: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    elevation: 20,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  headerContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    height: HEADER_CONTENT_H,
  },
  headerTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: "600",
    fontFamily: FONT,
    textAlign: "center",
    marginHorizontal: 12,
  },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    overflow: "hidden",
    borderWidth: 0.7,
    borderColor: "rgba(255,255,255,0.3)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  heroWrap: {
    alignSelf: "center",
    position: "relative",
    width: 220,
    height: 220,
    marginTop: 22,
    marginBottom: 18,
  },
  hero: {
    width: "100%",
    height: "100%",
    borderRadius: 12,
    backgroundColor: "#1c1c1e",
    borderWidth: HAIRLINE,
    borderColor: "rgba(255, 255, 255, 0.26)",
  },
  titleWrap: {
    width: "100%",
    paddingHorizontal: 24,
    alignItems: "center",
  },
  title: {
    fontWeight: "700",
    fontFamily: FONT,
    textAlign: "center",
    width: "100%",
    includeFontPadding: false,
  },
  artist: {
    fontWeight: "500",
    marginTop: 2,
    fontFamily: FONT,
    textAlign: "center",
    width: "100%",
    includeFontPadding: false,
    opacity: 0.9,
    fontSize: 20,
    lineHeight: 26,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    marginTop: 6,
    paddingHorizontal: 24,
    rowGap: 2,
  },
  meta: {
    fontSize: 12.5,
    textAlign: "center",
    fontFamily: FONT,
    flexShrink: 1,
  },
  losslessIcon: {
    width: 16,
    height: 16,
    marginLeft: 2,
  },

  controlsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    gap: 16,
    marginTop: 18,
    marginBottom: 18,
  },
  circleBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 0.5,
    borderColor: "#ffffff4d",
  },
  playBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    height: 50,
    minWidth: 160,
    paddingHorizontal: 28,
    borderRadius: 24,
    gap: 8,
  },
  playText: { fontSize: 16, fontWeight: "700", fontFamily: "Roboto-Bold" },
  divider: {
    height: 1,
    marginHorizontal: 16,
    marginBottom: 6,
  },

  // -- Song row: fixed height, everything centred top/bottom --
  songRow: {
    flexDirection: "row",
    alignItems: "center",
    height: ROW_HEIGHT,
    paddingHorizontal: 16,
    paddingVertical: 0,
  },

  selectedSongRow: {
    backgroundColor: "rgba(255, 255, 255, 0.12)",
  },
  dotCol: {
    width: 1,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 2,
    marginLeft: -8,
  },
  playingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  starCol: {
    width: 12,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 0,
  },
  star: {
    fontSize: 12,
    lineHeight: 14,
    includeFontPadding: false,
  },
  countWrap: {
    width: 22,
    minWidth: 22,
    height: ROW_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
  },
  count: {
    textAlign: "center",
    fontSize: 16,
    lineHeight: 20,
    fontFamily: FONT,
    includeFontPadding: false,
  },

  songInfo: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
    marginRight: 0,
    marginLeft: 18,
  },
  songTitle: {
    fontSize: 16,
    fontWeight: "500",
    fontFamily: FONT,
    flexShrink: 1,
    lineHeight: 20,
    includeFontPadding: false,
  },
  songArtist: {
    fontSize: 13,
    marginTop: 3,
    fontFamily: FONT,
    flexShrink: 1,
    lineHeight: 16,
    includeFontPadding: false,
  },
  dotsHit: {
    paddingHorizontal: 6,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },

  dots: { width: 17, height: 17 },
  sep: {
    height: 1,
    marginLeft: SEP_LEFT,
    marginRight: 16,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  footerMeta: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
  },
  footerDate: { fontSize: 16, fontWeight: "500", fontFamily: FONT },
  footerCount: {
    fontSize: 15,
    fontWeight: "500",
    marginTop: 4,
    fontFamily: FONT,
  },
  footerMasterRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 2,
  },
  footerMasterIcon: {
    width: 28,
    height: 28,
    marginRight: 8,
  },
  footerMasterText: {
    fontSize: 16,
    fontFamily: FONT,
    fontWeight: "500",
  },
  empty: {
    alignItems: "center",
    paddingTop: 40,
    paddingHorizontal: 32,
  },
  emptyTitle: { fontSize: 18, fontWeight: "600", fontFamily: FONT },
  emptyText: {
    marginTop: 6,
    fontSize: 13,
    textAlign: "center",
    fontFamily: FONT,
  },

  menuCard: {
    position: "absolute",
    borderRadius: 12,
    overflow: "hidden",
  },
  menuRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  menuText: {
    fontSize: 15,
    fontWeight: "500",
    fontFamily: FONT,
  },

  modalRoot: { flex: 1, justifyContent: "flex-end" },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sheetHandle: {
    width: 42,
    height: 5,
    borderRadius: 4,
    alignSelf: "center",
    marginBottom: 16,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  sheetArt: {
    width: 60,
    height: 60,
    borderRadius: 8,
    backgroundColor: "#1c1c1e",
  },
  sheetHeaderText: { flex: 1, marginLeft: 14, minWidth: 0 },
  sheetTitle: { fontSize: 15, fontWeight: "600", fontFamily: FONT },
  sheetSub: { fontSize: 12.5, marginTop: 4, fontFamily: FONT },
  sheetDivider: { height: StyleSheet.hairlineWidth, marginBottom: 4 },

  option: {
    minHeight: 52,
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  optionIcon: { width: 20, height: 20 },
  optionText: { fontSize: 16, fontFamily: FONT },

  subHeader: {
    fontSize: 12.5,
    fontFamily: FONT,
    paddingHorizontal: 4,
    paddingTop: 10,
    paddingBottom: 6,
  },
  selectedSongBackground: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: "rgba(255, 255, 255, 0.19)",
  },
  noPlaylists: {
    fontSize: 14,
    textAlign: "center",
    paddingVertical: 24,
    fontFamily: FONT,
  },
  nameInput: {
    height: 48,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    fontSize: 16,
    fontFamily: FONT,
    marginHorizontal: 4,
    marginBottom: 12,
  },
  createBtn: {
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 4,
    marginBottom: 4,
  },
  createBtnText: { fontSize: 16, fontWeight: "700", fontFamily: FONT },
  cancel: {
    marginTop: 8,
    paddingVertical: 14,
    alignItems: "center",
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  cancelText: { fontSize: 16, fontFamily: FONT },
});