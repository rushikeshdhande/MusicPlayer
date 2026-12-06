// src/components/player/MiniPlayer.tsx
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
  TouchableOpacity,
  StyleSheet,
  Image,
  Animated,
  PanResponder,
  Dimensions,
  ImageStyle,
  Modal,
  Pressable,
  BackHandler,
  LayoutChangeEvent,
  StatusBar,
  Easing,
  Platform,
  Share,
  FlatList,
  ScrollView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getColors } from "react-native-image-colors";
import { VideoView } from "expo-video";
import * as ScreenOrientation from "expo-screen-orientation";
import { BlurView } from "expo-blur";
import TrackPlayer, { usePlaybackState } from "@rntp/player";
import {
  isTrackPlayerAvailable,
  getTrackPlayer,
} from "../../../core/services/audio/trackPlayerSafe";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { openAlbumDetails } from "../../../core/navigation/navigationService";
import { usePlayerStore } from "../../../core/stores/playerStore";
import { useMediaStore } from "../../../core/stores/mediaStore";
import { useVideoStore } from "../../../core/stores/videoStore";
import { useVideoBridge } from "../../../core/stores/videoPlayerBridge";
import { useSettingsStore } from "../../../core/stores/settingsStore";
import { useRadioStore } from "../../../core/stores/radioStore";
import { useAudioPlayer } from "../../../core/hooks/useAudioPlayer";
import { useTheme } from "../../../core/hooks/useTheme";
import { readId3Tags, isUnknownArtist, SongTags } from "../../../core/utils/id3Tags";
import { showToast } from "../../../core/utils/toast";
import { shareSong, shareMusicVideo } from "../../../core/utils/shareUrl";
import { waitForPlayerSetup } from "../../../core/services/audio/playerSetup";
import {
  getCachedTags,
  getCachedArtwork,
  hasCachedTags,
  readAndCacheTags,
} from "../../../core/services/audioTags/tagService";
import {
  toggleRadioPlayback,
  pauseRadio,
  radioSubtitle,
  radioStationToSong,
} from "../../../core/services/radio/radioPlayer";
import {
  playerExpansionProgress,
  playerExpansionShared,
} from "../../../core/navigation/playerAnimation";
import { PlayIcon, PauseIcon, ForwardIcon } from "../../../icons/Icons";
import { ExpandIcon } from "../../../icons/VideoIcons";
import { SleepTimerSheet, useSleepTimer, formatTimer } from "./SleepTimer";
import { ExpandedPreview, FullscreenPlayer } from "./Fullscreen";
import {
  RadioExpandedPreview,
  RadioArt,
  RadioStopIcon,
  radioFallbackColor,
} from "../Redio/RadioExpanded";
import { SF, sfFont } from "../../playerShared";

const { width: WIN_W, height: WIN_H } = Dimensions.get("window");

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

// â”€â”€ Constants â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const MUSIC_DEFAULT_PNG = require("../../../../assets/images/musicdefault.png");
const MUSIC_DEFAULT_SRC: string | null = (() => {
  try {
    const src = Image.resolveAssetSource(MUSIC_DEFAULT_PNG);
    return typeof src?.uri === "string" ? src.uri : null;
  } catch {
    return null;
  }
})();

const State: any = (require("@rntp/player") as any).State ?? {
  Playing: 3,
  Stopped: 5,
  Ended: 6,
};

const NAVBAR_HEIGHT = 56;
const NAVBAR_BOTTOM_GAP = 8;

const MINI_SIDE_MARGIN = 16;
const MINI_HEIGHT = 46;
const MINI_RADIUS = MINI_HEIGHT / 2;
const MINI_BORDER_WIDTH = 0.7;
const MINI_BORDER_COLOR_DARK = "rgba(218, 208, 208, 0.34)";
const MINI_BORDER_COLOR_LIGHT = "rgba(0, 0, 0, 0.14)";

const MINI_ART_SIZE = 36;
const MINI_VIDEO_W = 64;
const VIDEO_ASPECT = 9 / 16;
const MINI_ART_LEFT = MINI_SIDE_MARGIN + 12;
const MINI_ART_RADIUS = 6;
const MINI_ART_BORDER = 0.5;
const PLAYER_ART_RADIUS = 6;
const PLAYER_ART_MARGIN = 30;
const PLAYER_ART_TOP = 120;
const PLAYER_ART_GAP = 28;

const MINI_PLAY_ICON_SIZE = 24;
const MINI_PAUSE_ICON_SIZE = 28;
const MINI_FORWARD_ICON_SIZE = 32;

const AUTO_FULLSCREEN_DELAY_MS = 1000;
const CAPTURE_DY = 8;
const SNAP_VELOCITY = 0.5;
const FALLBACK_BG = "#141416";
const PULSE_PLAYING = 1.05;
const PULSE_PAUSED = 0.9;
const STORAGE_PLAYLISTS = "@library_playlists";
const UNKNOWN_ALBUM = "Untitled Album";

const RADIO_NAME_OVERRIDES: Record<string, string> = {
  "Bollywood 2010's": "Rushikesh Radio 1",
};
const RADIO_FROM_LABEL = "From Rushikesh Music";

const getGeometry = (screenW: number, screenH: number, insetBottom: number) => {
  const playerArt = screenW - PLAYER_ART_MARGIN * 2;
const bottomOffset = insetBottom + NAVBAR_BOTTOM_GAP + NAVBAR_HEIGHT;
  return {
    playerArt,
    bottomOffset,
    miniTop: screenH - bottomOffset - MINI_HEIGHT,
    blockTop: PLAYER_ART_TOP + playerArt + PLAYER_ART_GAP,
  };
};

// â”€â”€ Color helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const hexToRgb = (hex: string) => {
  if (typeof hex !== "string") return null;
  let h = hex.trim().replace(/^#/, "");
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  if (h.length === 8) h = h.slice(0, 6);
  if (h.length !== 6) return null;
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return null;
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
};

const rgbToHex = (r: number, g: number, b: number) =>
  "#" +
  [r, g, b]
    .map((n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0"))
    .join("");

const mixHex = (a: string, b: string, t: number) => {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  if (!A || !B) return b;
  return rgbToHex(
    A.r + (B.r - A.r) * t,
    A.g + (B.g - A.g) * t,
    A.b + (B.b - A.b) * t,
  );
};

const darkenHex = (hex: string, factor: number) => {
  const c = hexToRgb(hex);
  return c ? rgbToHex(c.r * factor, c.g * factor, c.b * factor) : FALLBACK_BG;
};

const pickBackgroundColor = (result: any): string => {
  if (!result) return FALLBACK_BG;
  const candidates: (string | undefined)[] =
    result.platform === "ios"
      ? [result.primary, result.background, result.secondary, result.detail]
      : [
        result.dominant,
        result.average,
        result.darkVibrant,
        result.muted,
        result.darkMuted,
        result.vibrant,
        result.lightVibrant,
        result.lightMuted,
      ];
  const picked = candidates.find((c) => typeof c === "string" && hexToRgb(c));
  if (!picked) return FALLBACK_BG;
  const { r, g, b } = hexToRgb(picked)!;
  const brightness = (r * 299 + g * 587 + b * 114) / 1000;
  const factor =
    brightness > 210 ? 0.45 : brightness > 170 ? 0.6 : brightness > 120 ? 0.75 : 0.9;
  return darkenHex(picked, factor);
};

const colorCache = new Map<string, string>();

const useArtworkColor = (uri: string | null, fallbackUri: string | null) => {
  const [, force] = useState(0);
  const lastRef = useRef(FALLBACK_BG);
  const effectiveUri = uri ?? fallbackUri ?? null;

  useEffect(() => {
    if (!effectiveUri || colorCache.has(effectiveUri)) return;
    let cancelled = false;
    getColors(effectiveUri, {
      fallback: FALLBACK_BG,
      cache: true,
      key: effectiveUri,
    })
      .then((r: any) => colorCache.set(effectiveUri, pickBackgroundColor(r)))
      .catch(() => colorCache.set(effectiveUri, FALLBACK_BG))
      .finally(() => {
        if (colorCache.size > 150) {
          colorCache.delete(colorCache.keys().next().value as string);
        }
        if (!cancelled) force((n) => n + 1);
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveUri]);

  if (!effectiveUri) return FALLBACK_BG;
  const cached = colorCache.get(effectiveUri);
  if (cached) lastRef.current = cached;
  return cached ?? lastRef.current;
};

const ColorFade = React.memo(function ColorFade({
  color,
  opacity,
  duration = 600,
}: {
  color: string;
  opacity: Animated.AnimatedInterpolation<number> | number;
  duration?: number;
}) {
  const [display, setDisplay] = useState(color);
  const currentRef = useRef(color);

  useEffect(() => {
    const from = currentRef.current;
    if (from === color) return;
    const start = Date.now();
    let raf = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / duration);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const c = t >= 1 ? color : mixHex(from, color, eased);
      currentRef.current = c;
      setDisplay(c);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [color, duration]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: display, opacity }]}
    />
  );
});

// â”€â”€ Artwork components â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const normalizeArtwork = (raw: any): string | null => {
  if (!raw || typeof raw !== "string") return null;
  const t = raw.trim();
  const lower = t.toLowerCase();
  if (
    !t ||
    lower === "null" ||
    lower === "undefined" ||
    lower.endsWith("/null") ||
    lower.endsWith("/undefined") ||
    lower === "file://" ||
    lower === "file:///"
  ) {
    return null;
  }
  return /^(http|file:\/\/|content:\/\/|ph:\/\/|data:)/.test(t)
    ? t
    : `file://${t}`;
};

const DefaultSongArt = React.memo(function DefaultSongArt({
  size,
}: {
  size: number;
}) {
  const [failed, setFailed] = useState(false);
  const theme = useTheme() as any;
  const isDark = theme.mode === "dark";

  return (
    <View
      style={{
        width: size,
        height: size,
        backgroundColor: isDark ? "#1c1c1e" : "#bcbcc4",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      {failed ? (
        <Text
          style={{
            color: isDark ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.55)",
            fontSize: size * 0.5,
            fontWeight: "700",
          }}
        >
          â™ª
        </Text>
      ) : (
        <Image
          source={MUSIC_DEFAULT_PNG}
          style={{ width: size, height: size }}
          resizeMode="cover"
          fadeDuration={0}
          onError={() => setFailed(true)}
        />
      )}
    </View>
  );
});

const SmoothArt = React.memo(function SmoothArt({
  uri,
  size,
}: {
  uri: string | null;
  size: number;
}) {
  const [shown, setShown] = useState<string | null>(null);
  const [bad, setBad] = useState<Record<string, true>>({});
  const [slow, setSlow] = useState<string | null>(null);

  useEffect(() => {
    if (!uri) setShown(null);
  }, [uri]);

  const markBad = useCallback(
    (u: string) => setBad((p) => (p[u] ? p : { ...p, [u]: true })),
    [],
  );

  const uriOk = !!uri && !bad[uri];
  const baseUri = uriOk && shown && !bad[shown] ? shown : null;
  const loadingUri = uriOk && uri !== shown ? uri : null;

  useEffect(() => {
    if (!loadingUri) return;
    const t = setTimeout(() => setSlow(loadingUri), 1200);
    return () => clearTimeout(t);
  }, [loadingUri]);

  const showDefault = !baseUri && (!uriOk || slow === uri);
  const fill = {
    position: "absolute",
    left: 0,
    top: 0,
    width: size,
    height: size,
  } as const;

  return (
    <View style={{ width: size, height: size, overflow: "hidden" }}>
      {baseUri ? (
        <Image
          source={{ uri: baseUri }}
          style={fill}
          resizeMode="cover"
          fadeDuration={0}
          onError={() => markBad(baseUri)}
        />
      ) : showDefault ? (
        <DefaultSongArt size={size} />
      ) : (
        <View style={[fill, { backgroundColor: "rgba(255,255,255,0.08)" }]} />
      )}

      {loadingUri ? (
        <Image
          key={loadingUri}
          source={{ uri: loadingUri }}
          style={fill}
          resizeMode="cover"
          fadeDuration={0}
          onLoad={() => setShown(loadingUri)}
          onError={() => {
            markBad(loadingUri);
            setShown(null);
          }}
        />
      ) : null}
    </View>
  );
});

const VideoArt = React.memo(function VideoArt({
  thumb,
  width,
  height,
  expanded,
  showVideo,
  player,
}: {
  thumb: string | null;
  width: number;
  height: number;
  expanded: boolean;
  showVideo: boolean;
  player: any;
}) {
  const fit = expanded ? "contain" : "cover";
  return (
    <View style={{ width, height, backgroundColor: "#000", overflow: "hidden" }}>
      {thumb ? (
        <Image
          source={{ uri: thumb }}
          style={{ width, height }}
          resizeMode={fit}
          fadeDuration={0}
        />
      ) : null}
      {showVideo && player ? (
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit={fit}
          nativeControls={false}
          allowsPictureInPicture={false}
          surfaceType="textureView"
        />
      ) : null}
    </View>
  );
});

// â”€â”€ Song metadata â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const cleanName = (raw?: string | null, fallback = ""): string => {
  if (!raw) return fallback;
  const s = String(raw)
    .replace(/[\(\[\{<][^\)\]\}>]*[\)\]\}>]/g, " ")
    .replace(/\bwww\.[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi, " ")
    .replace(
      /\b[a-z0-9-]+\.(?:com|net|org|in|co|se|pk|info|me|cc|xyz|live|fm|io|app|tv|club|site|online)\b/gi,
      " ",
    )
    .replace(/[\s_\-â€“â€”|:@~â€¢Â·]+/g, " ")
    .trim();
  return s || fallback;
};

const useSongMeta = (song: any) => {
  const [, force] = useState(0);
  const id = song?.id;

  useEffect(() => {
    if (!song || hasCachedTags(String(song.id))) return;
    const uri = song.uri ?? song.path;
    if (!uri) return;
    let cancelled = false;
    readAndCacheTags(String(song.id), uri)
      .then(() => !cancelled && force((n) => n + 1))
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (!song) return { title: "Untitled", artist: "various artists.", album: "" };

  const tags: any = getCachedTags(String(song.id)) ?? {};
  const str = (v: any) => String(v ?? "").trim();

  const artist =
    [str(tags.artist), str(song.artist), str(tags.albumArtist), str(song.albumArtist)].find(
      (v) => v && !isUnknownArtist(v),
    ) || "various artists.";

  return {
    title: str(tags.title) || song.title || "Untitled",
    artist,
    album: str(tags.album) || (typeof song.album === "string" ? song.album : ""),
  };
};

// native track -> app song object
const toSong = (t: any) => {
  const art = t.artworkUrl ?? t.artwork;
  return {
    id: String(t.mediaId ?? t.id ?? t.trackId),
    title: t.title || "Untitled",
    artist: t.artist || "various artists.",
    album: t.albumTitle || t.album || UNKNOWN_ALBUM,
    artwork: art,
    uri: t.url,
    duration: t.duration || 0,
    albumArt: art ?? null,
    fileName: "",
    fileSize: 0,
    dateAdded: Date.now(),
    dateModified: Date.now(),
    isFavorite: false,
  };
};

// â”€â”€ Radio helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
type NowPlaying = { title: string; artist: string };

const radioDisplayName = (name?: string | null) => {
  const n = String(name ?? "").trim();
  return RADIO_NAME_OVERRIDES[n] || n || "Live Radio";
};

const sameText = (a?: string, b?: string) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

const getActiveItem = async (): Promise<any> => {
  const TP: any = TrackPlayer;
  if (typeof TP.getActiveMediaItem === "function") return TP.getActiveMediaItem();
  if (typeof TP.getActiveTrack === "function") return TP.getActiveTrack();
  return null;
};

/** Live song name from the stream metadata. */
const useRadioNowPlaying = (
  active: boolean,
  stationName: string,
  stationSubtitle: string,
): NowPlaying | null => {
  const [np, setNp] = useState<NowPlaying | null>(null);

  useEffect(() => {
    setNp(null);
    if (!active) return;
    let cancelled = false;

    const read = async () => {
      try {
        const item = await getActiveItem();
        if (cancelled || !item) return;

        let title = String(item.title ?? "").trim();
        let artist = String(item.artist ?? "").trim();
        if (sameText(title, stationName)) title = "";
        if (sameText(artist, stationName) || sameText(artist, stationSubtitle))
          artist = "";

        if (title && !artist && title.includes(" - ")) {
          const [a, ...rest] = title.split(" - ");
          artist = a.trim();
          title = rest.join(" - ").trim();
        }

        if (!title) return setNp((p) => (p ? null : p));
        setNp((p) =>
          p && p.title === title && p.artist === artist ? p : { title, artist },
        );
      } catch { }
    };

    read();
    const timer = setInterval(read, 2000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [active, stationName, stationSubtitle]);

  return np;
};

// cover art for the live song (iTunes Search, no API key)
const radioArtCache = new Map<string, string | null>();

const fetchSongArt = async (artist: string, title: string) => {
  const key = `${artist}|${title}`.toLowerCase();
  if (radioArtCache.has(key)) return radioArtCache.get(key) ?? null;

  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 6000);
  try {
    const term = encodeURIComponent(`${artist} ${title}`.trim());
    const res = await fetch(
      `https://itunes.apple.com/search?term=${term}&entity=song&limit=1`,
      { signal: ctrl.signal },
    );
    const json: any = await res.json();
    const raw: string | undefined = json?.results?.[0]?.artworkUrl100;
    const art = raw ? raw.replace(/\/\d+x\d+bb\./, "/600x600bb.") : null;
    radioArtCache.set(key, art);
    if (radioArtCache.size > 100) {
      radioArtCache.delete(radioArtCache.keys().next().value as string);
    }
    return art;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
};

const useRadioSongArt = (np: NowPlaying | null) => {
  const [art, setArt] = useState<string | null>(null);
  const title = np?.title ?? "";
  const artist = np?.artist ?? "";

  useEffect(() => {
    setArt(null);
    if (!title) return;
    let cancelled = false;
    fetchSongArt(artist, title).then((u) => !cancelled && setArt(u));
    return () => {
      cancelled = true;
    };
  }, [title, artist]);

  return art;
};

// push the cover to the native notification / lock screen
const pushArtworkToNotification = async (art: string) => {
  const TP: any = TrackPlayer;
  try {
    const meta = { artwork: art, artworkUrl: art };
    if (typeof TP.updateNowPlayingMetadata === "function") {
      await TP.updateNowPlayingMetadata(meta);
      return;
    }
    const idx =
      (typeof TP.getActiveMediaItemIndex === "function"
        ? await TP.getActiveMediaItemIndex()
        : typeof TP.getActiveTrackIndex === "function"
          ? await TP.getActiveTrackIndex()
          : 0) ?? 0;
    if (typeof TP.updateMetadataForTrack === "function")
      await TP.updateMetadataForTrack(idx, meta);
    else if (typeof TP.updateMediaItem === "function")
      await TP.updateMediaItem(idx, meta);
    else if (typeof TP.updateMediaItemMetadata === "function")
      await TP.updateMediaItemMetadata(idx, meta);
  } catch (e) {
    console.log("[MiniPlayer] notification artwork update failed:", e);
  }
};

// â”€â”€ Small UI helpers for the popups â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const Sheet = ({
  visible,
  onClose,
  bg,
  maxHeight,
  clearBackdrop,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  bg: string;
  maxHeight?: number;
  clearBackdrop?: boolean;
  children: React.ReactNode;
}) => (
  <Modal
    visible={visible}
    transparent
    animationType="slide"
    onRequestClose={onClose}
  >
    <Pressable
      style={[styles.modalBackdrop, clearBackdrop && { backgroundColor: "transparent" }]}
      onPress={onClose}
    >
      <Pressable
        style={[styles.optionsSheet, { backgroundColor: bg, maxHeight }]}
        onPress={(e) => e.stopPropagation()}
      >
        {children}
      </Pressable>
    </Pressable>
  </Modal>
);

const SheetTitle = ({ color, children }: { color: string; children: React.ReactNode }) => (
  <Text
    style={[
      styles.optionsSongTitle,
      { color, fontSize: 17, marginBottom: 12, textAlign: "center" },
    ]}
  >
    {children}
  </Text>
);

const EmptyText = ({ color, children }: { color: string; children: string }) => (
  <Text
    style={{
      color,
      fontSize: 14,
      fontFamily: SF.regular,
      textAlign: "center",
      paddingVertical: 24,
    }}
  >
    {children}
  </Text>
);

const CloseButton = ({
  label,
  color,
  borderColor,
  onPress,
}: {
  label: string;
  color: string;
  borderColor: string;
  onPress: () => void;
}) => (
  <TouchableOpacity
    style={[styles.cancelButton, { borderTopColor: borderColor, marginTop: 12 }]}
    onPress={onPress}
  >
    <Text style={[styles.cancelText, { color }]}>{label}</Text>
  </TouchableOpacity>
);

// â”€â”€ MiniPlayer â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
type MiniPlayerProps = { blurTargetRef?: React.RefObject<any> };

export default function MiniPlayer({ blurTargetRef }: MiniPlayerProps = {}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const dynamicBg = useSettingsStore((s) => s.dynamicBg);

  useEffect(() => {
    if (Platform.OS === "android" && !blurTargetRef) {
      console.warn(
        "[MiniPlayer] blurTargetRef is missing, so the glass blur is off on Android. " +
        "In RootNavigator use: <MiniPlayer blurTargetRef={blurTargetRef} />",
      );
    }
  }, [blurTargetRef]);

  // screen size
  const [box, setBox] = useState({ w: WIN_W, h: WIN_H });
  const SCREEN_W = box.w;
  const SCREEN_H = box.h;
  const onRootLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width <= 0 || height <= 0) return;
    setBox((p) =>
      Math.abs(p.w - width) < 0.5 && Math.abs(p.h - height) < 0.5
        ? p
        : { w: width, h: height },
    );
  }, []);

  // theme / glass
  const isDark = theme.mode === "dark";
  const miniText = theme.text;
  const glass = theme.glass;
  const glassFrost = clamp(glass.frostBlur, 0, 30);
  const glassBlurIntensity = (glassFrost / 30) * 100;
  const glassGray = Math.round(clamp(glass.tintColor, 0, 255));
  const glassTint = `rgba(${glassGray},${glassGray},${glassGray},${clamp(glass.tintOpacity, 0, 1)})`;
  const miniBorderBase = isDark ? MINI_BORDER_COLOR_DARK : MINI_BORDER_COLOR_LIGHT;

  // â”€â”€ music song (held for 500ms so the mini player doesn't flicker) â”€â”€
  const liveSong = usePlayerStore((s) => s.currentTrack);
  const [heldSong, setHeldSong] = useState(liveSong);

  useEffect(() => {
    if (liveSong) {
      setHeldSong(liveSong);
      return;
    }
    const ps: any = usePlayerStore.getState();
    const delay = !ps.queue || ps.queue.length === 0 ? 0 : 500;
    const t = setTimeout(() => setHeldSong(null), delay);
    return () => clearTimeout(t);
  }, [liveSong]);

  const musicSong = liveSong ?? heldSong;

  // ─── LIVE PROGRESS (polling — works even if useProgress doesn't fire) ─
  const [tpPosition, setTpPosition] = useState(0);
  const [tpDuration, setTpDuration] = useState(0);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setInterval> | null = null;

    const tick = async () => {
      try {
        const TP: any = TrackPlayer;
        if (typeof TP.getProgress === "function") {
          const p = await TP.getProgress();
          if (!alive || !p) return;
          setTpPosition(Number(p.position) || 0);
          setTpDuration(Number(p.duration) || 0);
          return;
        }
        if (typeof TP.getPosition === "function") {
          const pos = await TP.getPosition();
          if (alive && typeof pos === "number") setTpPosition(pos);
        }
        if (typeof TP.getDuration === "function") {
          const dur = await TP.getDuration();
          if (alive && typeof dur === "number") setTpDuration(dur);
        }
      } catch {
        /* player not ready — keep last value */
      }
    };

    tick();
    timer = setInterval(tick, 250);

    return () => {
      alive = false;
      if (timer) clearInterval(timer);
    };
  }, [musicSong?.id]);

  // â”€â”€ restore player state after app restart â”€â”€
  const hasSyncedRef = useRef(false);
  useEffect(() => {
    let mounted = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;

    const isNotReadyError = (err: any) => {
      const m = String(err?.message ?? err).toLowerCase();
      return (
        m.includes("unavailable") ||
        m.includes("not initialized") ||
        m.includes("not ready")
      );
    };

    const sync = async () => {
      if (!mounted || hasSyncedRef.current) return;
      if (usePlayerStore.getState().currentTrack) {
        hasSyncedRef.current = true;
        return;
      }

      try {
        await waitForPlayerSetup();
        if (!mounted) return;

        const TP: any = TrackPlayer;
        const active = await getActiveItem();
        if (!mounted) return;
        if (!active) {
          hasSyncedRef.current = true;
          return;
        }

        const current = toSong(active);

        let queue: any[] = [];
        try {
          const native: any =
            typeof TP.getQueue === "function" ? await TP.getQueue() : [];
          queue = Array.isArray(native) ? native.map(toSong) : [];
        } catch (e) {
          console.log("[MiniPlayer] Queue restore failed:", e);
        }
        if (!queue.some((s) => s.id === current.id)) queue.unshift(current);
        const index = queue.findIndex((s) => s.id === current.id);
        usePlayerStore.getState().setQueue(queue, index >= 0 ? index : 0);

        let playing = false;
        try {
          if (typeof TP.isPlaying === "function") playing = !!TP.isPlaying();
          else if (typeof TP.getState === "function")
            playing = (await TP.getState()) === State.Playing;
        } catch { }
        usePlayerStore.getState().setPlaying(playing);

        setHeldSong(current as any);
        hasSyncedRef.current = true;
      } catch (error: any) {
        if (!mounted) return;
        if (isNotReadyError(error) && attempts < 5) {
          attempts++;
          retryTimer = setTimeout(sync, 1000);
        } else {
          console.log("[MiniPlayer] Restore skipped:", error?.message ?? error);
          hasSyncedRef.current = true;
        }
      }
    };

    sync();
    return () => {
      mounted = false;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, []);

  // â”€â”€ video â”€â”€
  const videoCurrent: any = useVideoStore((s) => s.current);
  const videoExpanded = useVideoStore((s) => s.expanded);
  const videoPlayToken = useVideoStore((s) => s.playToken);
  const videoFavs: any = useVideoStore((s) => s.favourites);
  const toggleVideoFav = useVideoStore((s) => s.toggleFav);
  const nextVideo = useVideoStore((s) => s.next);
  const prevVideo = useVideoStore((s) => s.prev);
  const videoQueue: any[] = useVideoStore((s) => s.queue) as any;
  const videoPinned = useVideoStore((s: any) => !!s.pinned?.[videoCurrent?.id]);
  const togglePin = useVideoStore((s: any) => s.togglePin);
  const playNextFavourite = useVideoStore((s: any) => s.playNextFavourite);
  const videoPlayer = useVideoBridge((s) => s.player);
  const videoPlaying = useVideoBridge((s) => s.isPlaying);

  const isVideo = !!videoCurrent;
  const isVideoRef = useRef(isVideo);
  isVideoRef.current = isVideo;

  const videoIdx = (videoQueue || []).findIndex((v: any) => v?.id === videoCurrent?.id);
  const hasNextVideo = videoIdx !== -1 && videoIdx < (videoQueue?.length ?? 0) - 1;
  const hasNextVideoRef = useRef(hasNextVideo);
  hasNextVideoRef.current = hasNextVideo;

  // â”€â”€ radio â”€â”€
  const radioStation = useRadioStore((s) => s.station);
  const isRadio = !!radioStation && !isVideo;
  const isRadioRef = useRef(isRadio);
  isRadioRef.current = isRadio;

  const radioSong = useMemo(
    () => (radioStation ? radioStationToSong(radioStation) : null),
    [radioStation],
  );
  const song: any = isRadio ? radioSong : musicSong;

  const radioNow = useRadioNowPlaying(
    isRadio,
    radioStation?.name ?? "",
    radioStation ? radioSubtitle(radioStation) : "",
  );
  const radioLabel = radioDisplayName(radioStation?.name);
  const radioSongArt = useRadioSongArt(radioNow);
  const stationArt: string | null =
    (radioSong as any)?.artwork ?? (radioSong as any)?.albumArt ?? null;

  useEffect(() => {
    if (!isRadio) return;
    const target = radioSongArt ?? stationArt;
    if (target) void pushArtworkToNotification(target);
  }, [isRadio, radioSongArt, stationArt]);

  // leave radio mode when a song / playlist is started
  const queueList: any[] = usePlayerStore((s) => s.queue) as any;
  useEffect(() => {
    const r = useRadioStore.getState();
    if (r.station && queueList !== r.baseQueue) r.clear();
  }, [queueList]);

  // â”€â”€ music playback state â”€â”€
  const meta = useSongMeta(isVideo || isRadio ? null : song);
  const favorites = useMediaStore((s) => s.favoritesSong);
  const toggleFav = useMediaStore((s) => s.toggleSongFavorite);
  const musicPlaying = usePlayerStore((s) => s.isPlaying);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const repeatMode = usePlayerStore((s) => String((s as any).repeat ?? "off"));
  const isRepeatOne = repeatMode === "one";

  const hasNextSong = usePlayerStore((s) => {
    const len = s.queue.length;
    const idx = s.currentIndex;
    if (idx < 0 || len === 0) return false;
    const rep = String(s.repeat);
    if (rep !== "off" && rep !== "one") return true;
    if (s.shuffle && len > 1) return true;
    return idx < len - 1;
  });
  const hasNextSongRef = useRef(hasNextSong);
  hasNextSongRef.current = hasNextSong;
  const canGoNext = isVideo ? hasNextVideo : isRadio ? false : hasNextSong;

  const { playPause, next, prev, seek, loadAndPlay } = useAudioPlayer();

  const playbackState = usePlaybackState();
  const nativeState = (playbackState as any)?.state ?? playbackState;
  const musicEnded = nativeState === State.Ended || nativeState === State.Stopped;
  const musicEndedRef = useRef(false);
  musicEndedRef.current = musicEnded;

  const isPlaying = isVideo ? videoPlaying : !musicEnded && musicPlaying;

  useEffect(() => {
    if (!isVideo && musicEnded) usePlayerStore.getState().setPlaying(false);
  }, [musicEnded, isVideo]);

  // â”€â”€ display values â”€â”€
  const displayTitle = isVideo
    ? (videoCurrent.title ?? "")
    : isRadio
      ? radioNow?.title || radioLabel
      : meta.title;
  const displayArtist = isVideo
    ? (videoCurrent.artist ?? "")
    : isRadio
      ? (radioNow?.artist?.trim() || "")
      : meta.artist;
  const miniTitle = isVideo
    ? videoCurrent.title || "Untitled"
    : isRadio
      ? radioNow?.title || radioLabel
      : song?.title || "Untitled";
  const itemKey: string | number = isVideo ? `v:${videoCurrent.id}` : (song?.id ?? "none");

  const artworkUri = isVideo
    ? normalizeArtwork(videoCurrent.thumbnail)
    : isRadio && radioSongArt
      ? radioSongArt
      : normalizeArtwork(
        song?.artwork ??
        song?.albumArt ??
        (song ? getCachedArtwork(song.id) : null) ??
        null,
      );

  // â”€â”€ popups state â”€â”€
  const [showOptions, setShowOptions] = useState(false);
  const [showSleep, setShowSleep] = useState(false);
  const [addToOpen, setAddToOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [playlists, setPlaylists] = useState<any[]>([]);
  const [fullscreen, setFullscreen] = useState(false);
  const [fsAnimated, setFsAnimated] = useState(true);

  const sleep = useSleepTimer(() => {
    if (usePlayerStore.getState().isPlaying) {
      if (isRadioRef.current) void pauseRadio();
      else void playPause();
    }
  });

  // file tags (only read while the 3-dot popup is open)
  const tagCache = useRef<Record<string, SongTags>>({});
  const [fileTags, setFileTags] = useState<SongTags | null>(null);

  useEffect(() => {
    setFileTags(null);
  }, [song?.id]);

  useEffect(() => {
    if (!showOptions || !song || isVideo || isRadio) return;
    const id = String(song.id);
    const cached = tagCache.current[id];
    if (cached) return setFileTags(cached);

    const uri = song.uri ?? song.path;
    if (!uri) {
      tagCache.current[id] = {};
      return setFileTags({});
    }

    let cancelled = false;
    readId3Tags(uri)
      .then((t) => {
        tagCache.current[id] = t;
        if (!cancelled) setFileTags(t);
      })
      .catch(() => {
        tagCache.current[id] = {};
        if (!cancelled) setFileTags({});
      });
    return () => {
      cancelled = true;
    };
  }, [showOptions, song?.id, isVideo, isRadio]);

  // prefetch artwork for current + neighbouring songs
  useEffect(() => {
    if (artworkUri) Image.prefetch(artworkUri).catch(() => { });
  }, [artworkUri]);

  useEffect(() => {
    if (isVideoRef.current) return;
    const q = usePlayerStore.getState().queue;
    for (const i of [currentIndex - 1, currentIndex + 1, currentIndex + 2]) {
      const sg: any = q[i];
      if (!sg) continue;
      const u = normalizeArtwork(sg.artwork ?? sg.albumArt ?? getCachedArtwork(sg.id) ?? null);
      if (u) Image.prefetch(u).catch(() => { });
    }
  }, [currentIndex]);

  // â”€â”€ player controls â”€â”€
  const handlePlayPause = useCallback(() => {
    if (isVideoRef.current) {
      useVideoBridge.getState().togglePlay();
    } else if (isRadioRef.current) {
      toggleRadioPlayback().catch((e) => {
        console.log("[MiniPlayer] radio toggle failed:", e);
        showToast("Could not play this station");
      });
    } else if (musicEndedRef.current) {
      // queue / album finished -> start again from the first song
      const q = usePlayerStore.getState().queue;
      if (q.length > 0) void loadAndPlay(q, 0);
      else void playPause();
    } else {
      void playPause();
    }
  }, [playPause, loadAndPlay]);

  const handleNext = useCallback(() => {
    if (isRadioRef.current) return;
    if (isVideoRef.current) {
      if (hasNextVideoRef.current) nextVideo();
    } else if (hasNextSongRef.current) {
      void next();
    }
  }, [next, nextVideo]);

  const handlePrev = useCallback(() => {
    if (isRadioRef.current) return;
    if (isVideoRef.current) prevVideo();
    else void prev();
  }, [prev, prevVideo]);

  const handleSeek = useCallback(
    (sec: number) => {
      if (isVideoRef.current) useVideoBridge.getState().seekTo(sec);
      else seek(sec);
    },
    [seek],
  );

const toggleRepeatOne = useCallback(async () => {
  const st = usePlayerStore.getState();
  const nextMode = st.repeat === "one" ? "off" : "one";

  st.setRepeat(nextMode);

  // Push the same mode to native TrackPlayer
  try {
    if (isTrackPlayerAvailable()) {
      const TP = getTrackPlayer();
      if (typeof TP.setRepeatMode === "function") {
        const { RepeatMode } = await import("@rntp/player");
        await TP.setRepeatMode(
          nextMode === "one" ? RepeatMode.One : RepeatMode.Off,
        );
      }
    }
  } catch (e) {
    console.log("[MiniPlayer] setRepeatMode failed:", e);
  }

  showToast(nextMode === "one" ? "Repeat this song" : "Autoplay next song");
}, []);
  // artwork pulse on play / pause
  const artworkScale = useRef(new Animated.Value(1)).current;
  const pulseFirst = useRef(true);
  useEffect(() => {
    if (pulseFirst.current) {
      pulseFirst.current = false;
      return;
    }
    const t = setTimeout(() => {
      Animated.spring(artworkScale, {
        toValue: isPlaying ? PULSE_PLAYING : PULSE_PAUSED,
        friction: 5,
        useNativeDriver: false,
      }).start();
    }, 150);
    return () => clearTimeout(t);
  }, [isPlaying, artworkScale]);

  // â”€â”€ expand / collapse animation â”€â”€
  const progress = playerExpansionProgress;
  const valueRef = useRef<number>((progress as any)._value ?? 0);
  const [isOpen, setIsOpen] = useState(valueRef.current > 0.6);
  const isOpenRef = useRef(valueRef.current > 0.6);
  const [sheetShown, setSheetShown] = useState(valueRef.current > 0.02);
  const sheetShownRef = useRef(valueRef.current > 0.02);

  useEffect(() => {
    let lastPush = 0;
    const id = progress.addListener(({ value }) => {
      valueRef.current = value;

      const now = Date.now();
      if (now - lastPush >= 16) {
        lastPush = now;
        playerExpansionShared.value = value;
      }

      const open = value > 0.6;
      if (open !== isOpenRef.current) {
        isOpenRef.current = open;
        setIsOpen(open);
      }
      const shown = value > 0.02;
      if (shown !== sheetShownRef.current) {
        sheetShownRef.current = shown;
        setSheetShown(shown);
      }
    });
    return () => progress.removeListener(id);
  }, [progress]);

  const geo = getGeometry(SCREEN_W, SCREEN_H, insets.bottom);

  // entrance animation
  const enterAnim = useRef(new Animated.Value(0)).current;
  const hasBeenVisibleRef = useRef(false);
  const hasContent = !!(song || isVideo);
  const [entranceActive, setEntranceActive] = useState(false);

  useEffect(() => {
    if (hasContent && !hasBeenVisibleRef.current) {
      hasBeenVisibleRef.current = true;
      setEntranceActive(true);
      enterAnim.setValue(0);
      Animated.timing(enterAnim, {
        toValue: 1,
        duration: 340,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(() => setEntranceActive(false));
    } else if (!hasContent) {
      hasBeenVisibleRef.current = false;
      setEntranceActive(false);
      enterAnim.setValue(0);
    }
  }, [hasContent, enterAnim]);

  const enterTranslateY = enterAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [MINI_HEIGHT, 0],
  });

  const dragRangeRef = useRef(1);
  dragRangeRef.current = Math.max(1, geo.miniTop);

  const artColorRaw = useArtworkColor(
    artworkUri,
    isVideo || isRadio ? null : MUSIC_DEFAULT_SRC,
  );
  const artColor = dynamicBg
    ? isRadio && artColorRaw === FALLBACK_BG
      ? radioFallbackColor(radioStation?.name ?? displayTitle)
      : artColorRaw
    : FALLBACK_BG;

  const expandedOnDark = true;
  const settlingTo = useRef<0 | 1 | null>(null);
  const draggingRef = useRef(false);

  const settle = useCallback(
    (target: 0 | 1, velocityPxPerMs = 0) => {
      settlingTo.current = target;
      progress.stopAnimation();
      const velocity = (-velocityPxPerMs * 1000) / dragRangeRef.current;
      Animated.spring(progress, {
        toValue: target,
        velocity: Number.isFinite(velocity) ? velocity : 0,
        friction: 11,
        tension: 90,
        overshootClamping: true,
        useNativeDriver: false,
      }).start(({ finished }) => {
        if (finished && settlingTo.current === target) settlingTo.current = null;
      });

      if (isVideoRef.current && useVideoStore.getState().expanded !== (target === 1)) {
        useVideoStore.getState().setExpanded(target === 1);
      }
    },
    [progress],
  );

  const expand = useCallback(() => settle(1), [settle]);

  // â”€â”€ video fullscreen â”€â”€
  const enterFullscreen = useCallback(() => {
    setFullscreen(true);
    ScreenOrientation.unlockAsync().catch(() => { });
  }, []);

  const lockPortrait = () =>
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(
      () => { },
    );

  const exitFullscreen = useCallback(() => {
    setFsAnimated(true);
    setFullscreen(false);
    requestAnimationFrame(lockPortrait);
  }, []);

  const autoFsPendingRef = useRef(false);
  const autoFsSessionRef = useRef(false);
  const instantExpandRef = useRef(false);
  const restartRef = useRef(false);
  const fullscreenRef = useRef(false);
  fullscreenRef.current = fullscreen;
  const [autoFsNonce, setAutoFsNonce] = useState(0);

  useEffect(() => {
    autoFsSessionRef.current = false;
    autoFsPendingRef.current = false;
  }, [videoPlayToken]);

  useEffect(() => {
    if (!isVideo) {
      autoFsSessionRef.current = false;
      autoFsPendingRef.current = false;
      return;
    }
    if (autoFsSessionRef.current) return;

    autoFsSessionRef.current = true;
    autoFsPendingRef.current = true;

    const bridge = useVideoBridge.getState();
    if (restartRef.current) {
      restartRef.current = false;
      try {
        bridge.seekTo(0);
      } catch { }
    }
    bridge.player?.play?.();

    const timer = setTimeout(() => {
      autoFsPendingRef.current = false;
      const b = useVideoBridge.getState();
      if (!b.isPlaying) b.player?.play?.();
      instantExpandRef.current = true;
      setFsAnimated(false);
      enterFullscreen();
    }, AUTO_FULLSCREEN_DELAY_MS);

    return () => clearTimeout(timer);
  }, [isVideo, videoPlayToken, autoFsNonce, enterFullscreen]);

  const handleFsShow = useCallback(() => {
    if (!instantExpandRef.current) return;
    instantExpandRef.current = false;
    progress.stopAnimation();
    progress.setValue(1);
    settlingTo.current = null;
    if (isVideoRef.current && !useVideoStore.getState().expanded) {
      useVideoStore.getState().setExpanded(true);
    }
  }, [progress]);

  useEffect(() => {
    if (!isVideo || draggingRef.current || autoFsPendingRef.current) return;

    const target: 0 | 1 = videoExpanded ? 1 : 0;
    if (settlingTo.current === target) return;

    if (target === 1 && !fullscreenRef.current) {
      autoFsPendingRef.current = true;
      autoFsSessionRef.current = false;
      restartRef.current = true;
      setAutoFsNonce((n) => n + 1);
      return;
    }

    const current: 0 | 1 = valueRef.current > 0.5 ? 1 : 0;
    if (current !== target) settle(target);
  }, [videoExpanded, isVideo, settle]);

  // video ended / replaced by a song: collapse
  const wasVideoRef = useRef(false);
  useEffect(() => {
    if (wasVideoRef.current && !isVideo) {
      settle(0);
      if (fullscreen) {
        setFullscreen(false);
        lockPortrait();
      }
    }
    wasVideoRef.current = isVideo;
  }, [isVideo, settle, fullscreen]);

  // mount the video layer after two frames so the thumbnail shows first
  const [videoLayerReady, setVideoLayerReady] = useState(false);
  useEffect(() => {
    setVideoLayerReady(false);
    if (!isVideo) return;
    let id2 = 0;
    const id1 = requestAnimationFrame(() => {
      id2 = requestAnimationFrame(() => setVideoLayerReady(true));
    });
    return () => {
      cancelAnimationFrame(id1);
      if (id2) cancelAnimationFrame(id2);
    };
  }, [isVideo, videoCurrent?.url]);

  // â”€â”€ album â”€â”€
  const openAlbum = useCallback(() => {
    if (!song || isVideoRef.current) return;
    const albumName = cleanName(meta.album, UNKNOWN_ALBUM);
    const target = albumName.toLowerCase();

    const ids: any[] =
      target === UNKNOWN_ALBUM.toLowerCase()
        ? [song.id]
        : useMediaStore
          .getState()
          .songs.filter((s: any) => {
            const raw =
              getCachedTags(s.id)?.album ??
              (typeof s.album === "string" ? s.album : undefined);
            return cleanName(raw, UNKNOWN_ALBUM).toLowerCase() === target;
          })
          .map((s: any) => s.id);
    if (!ids.includes(song.id)) ids.push(song.id);

    if (!openAlbumDetails({ albumName, songIds: ids })) {
      showToast("Album page not available");
      return;
    }
    settle(0);
  }, [song, meta.album, settle]);

  // hardware back collapses the player
  useEffect(() => {
    if (!sheetShown) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      settle(0);
      return true;
    });
    return () => sub.remove();
  }, [sheetShown, settle]);

  // drag to expand / collapse
  const startValRef = useRef(0);
  const startDyRef = useRef(0);

  const shouldCapture = (_: any, g: any) =>
    Math.abs(g.dy) > CAPTURE_DY && Math.abs(g.dy) > Math.abs(g.dx) * 1.2;

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponderCapture: shouldCapture,
      onMoveShouldSetPanResponder: shouldCapture,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (_, g) => {
        draggingRef.current = true;
        startValRef.current = valueRef.current;
        startDyRef.current = g.dy;
        progress.stopAnimation((v) => {
          startValRef.current = v;
          valueRef.current = v;
        });
      },
      onPanResponderMove: (_, g) => {
        const deltaY = g.dy - startDyRef.current;
        const v = clamp(startValRef.current - deltaY / dragRangeRef.current, 0, 1);
        valueRef.current = v;
        progress.setValue(v);
      },
      onPanResponderRelease: (_, g) => {
        draggingRef.current = false;
        const deltaY = g.dy - startDyRef.current;
        const finalProgress = clamp(
          startValRef.current - deltaY / dragRangeRef.current,
          0,
          1,
        );
        const target: 0 | 1 =
          g.vy < -SNAP_VELOCITY ? 1 : g.vy > SNAP_VELOCITY ? 0 : finalProgress > 0.5 ? 1 : 0;
        settle(target, g.vy);
      },
      onPanResponderTerminate: () => {
        draggingRef.current = false;
        settle(valueRef.current > 0.5 ? 1 : 0);
      },
    }),
  ).current;

  // â”€â”€ 3-dot menu actions â”€â”€
  const handleShare = useCallback(async () => {
    setShowOptions(false);
    try {
      if (isVideo && videoCurrent) {
        await shareMusicVideo(videoCurrent);
      } else if (isRadio && radioStation) {
        await Share.share({
          message: `${radioStation.name} - listen live: ${radioStation.url_resolved || radioStation.url
            }`,
        });
      } else if (song) {
        await shareSong(song);
      }
    } catch (e) {
      console.log("[MiniPlayer] share error:", e);
    }
  }, [isVideo, videoCurrent, song, isRadio, radioStation]);

  // close the 3-dot popup, then open another one after the slide animation
  const openAfterOptions = useCallback((open: () => void, delay = 250) => {
    setShowOptions(false);
    setTimeout(open, delay);
  }, []);

  const openAddToPlaylist = useCallback(async () => {
    setShowOptions(false);
    try {
      const raw = await AsyncStorage.getItem(STORAGE_PLAYLISTS);
      setPlaylists(raw ? JSON.parse(raw) : []);
    } catch (e) {
      console.log("[MiniPlayer] load playlists error:", e);
      setPlaylists([]);
    }
    setTimeout(() => setAddToOpen(true), 250);
  }, []);

  const addCurrentSongToPlaylist = useCallback(
    async (target: any) => {
      if (!song) return;
      setAddToOpen(false);
      try {
        if ((target.songs ?? []).some((s: any) => s.id === song.id)) {
          showToast(`Already in "${target.name}"`);
          return;
        }
        const raw = await AsyncStorage.getItem(STORAGE_PLAYLISTS);
        const all: any[] = raw ? JSON.parse(raw) : [];
        const updated = all.map((p) =>
          p.id !== target.id
            ? p
            : {
              ...p,
              songs: [...(p.songs ?? []), song],
              updatedAt: Date.now(),
              artwork: p.artwork ?? song.artwork ?? song.albumArt ?? null,
            },
        );
        await AsyncStorage.setItem(STORAGE_PLAYLISTS, JSON.stringify(updated));
        showToast(`Added to "${target.name}"`);
      } catch (e) {
        console.log("[MiniPlayer] add to playlist error:", e);
        showToast("Could not add to playlist");
      }
    },
    [song],
  );

  // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // All hooks are above this line.
  if (!song && !isVideo) return null;

  const isFav = isVideo ? !!videoFavs?.[videoCurrent.id] : !!favorites[song.id];

  const onToggleFavAny = () => {
    if (isVideo) toggleVideoFav(videoCurrent.id);
    else toggleFav(song.id);
  };

  const closeOptions = () => setShowOptions(false);
  const favLabel = isFav ? "Remove from Favourites" : "Add to Favourite List";

  const optionRows: [string, () => void][] = isVideo
    ? [
      [
        videoPinned ? "Unpin Video" : "Pin Video",
        () => {
          togglePin?.(videoCurrent.id);
          closeOptions();
        },
      ],
      [
        favLabel,
        () => {
          toggleVideoFav(videoCurrent.id);
          closeOptions();
        },
      ],
      [
        "Play next Favourite video",
        () => {
          playNextFavourite?.();
          closeOptions();
        },
      ],
    ]
    : isRadio
      ? []
      : [
        [
          "Pin Song",
          () => {
            closeOptions();
            showToast("Pin song feature soon...");
          },
        ],
        [
          favLabel,
          () => {
            onToggleFavAny();
            closeOptions();
          },
        ],
        ["Add to Playlist", openAddToPlaylist],
        ["Share Song", handleShare],
        ["Queue", () => openAfterOptions(() => setQueueOpen(true))],
        [
          sleep.isActive
            ? `Sleep Timer Â· ${formatTimer(sleep.remainingSec ?? 0)}`
            : "Sleep Timer",
          () => openAfterOptions(() => setShowSleep(true), 350),
        ],
      ];

  const sheetTitle = isVideo
    ? videoCurrent.title || "Untitled"
    : fileTags?.title || song.title || "Untitled";
  const sheetArtist = isVideo ? videoCurrent.artist || "" : isRadio ? displayArtist : meta.artist;
  const sheetMovie = isRadio ? radioLabel : fileTags?.album || song.album || "Unknown Movie";

  // â”€â”€ animated values â”€â”€
  const interp = (inputRange: number[], outputRange: number[] | string[]) =>
    progress.interpolate({ inputRange, outputRange, extrapolate: "clamp" });

  const bgTop = interp([0, 1], [geo.miniTop, 0]);
  const bgBottom = interp([0, 0.15, 1], [geo.bottomOffset, 0, 0]);
  const bgSide = interp([0, 0.15, 1], [MINI_SIDE_MARGIN, 0, 0]);
  const bgRadius = interp([0, 1], [MINI_RADIUS, 0]);
  const innerRadius = interp([0, 1], [Math.max(0, MINI_RADIUS - MINI_BORDER_WIDTH), 0]);
  const miniBorderWidth = interp([0, 0.05], [MINI_BORDER_WIDTH, 0]);
  const miniBorderColor = interp([0, 0.05], [miniBorderBase, "rgba(234, 226, 226, 0)"]);
  const frameLeft = interp([0, 1], [-MINI_SIDE_MARGIN - MINI_BORDER_WIDTH, 0]);
  const frameTop = interp([0, 1], [-geo.miniTop - MINI_BORDER_WIDTH, 0]);
  const colorOpacity = interp([0, 0.1, 0.6, 1], [0, 0, 1, 1]);
  const miniContentY = interp([0, 1], [0, -56]);
  const miniContentOpacity = interp([0, 0.04], [1, 0]);
  const miniBgOpacity = miniContentOpacity;
  const blockY = interp([0, 0.5, 1], [SCREEN_H - geo.blockTop, SCREEN_H - geo.blockTop, 0]);
  const blockOpacity = interp([0.5, 0.8], [0, 1]);

  const artFixedSize = geo.playerArt;
  const artH = isVideo ? Math.round(geo.playerArt * VIDEO_ASPECT) : geo.playerArt;
  const miniArtW = isVideo ? MINI_VIDEO_W : MINI_ART_SIZE;
  const miniArtScaleValue = miniArtW / geo.playerArt;
  const artOffsetX = MINI_ART_LEFT + miniArtW / 2 - geo.playerArt / 2;
  const artOffsetY = geo.miniTop + MINI_HEIGHT / 2 - artH / 2;
  const artExpandedTop = PLAYER_ART_TOP + (geo.playerArt - artH) / 2;

  const artLeft = interp([0, 1], [artOffsetX, PLAYER_ART_MARGIN]);
  const artTop = interp([0, 1], [artOffsetY, artExpandedTop]);
  const artBaseScale = interp([0, 1], [miniArtScaleValue, 1]);
  const oneMinusProgress = interp([0, 1], [1, 0]);
  const pulseScale = Animated.add(
    oneMinusProgress,
    Animated.multiply(progress, artworkScale),
  );
  const artTransform = Animated.multiply(artBaseScale, pulseScale);
  const artRadius = interp([0, 1], [MINI_ART_RADIUS / miniArtScaleValue, PLAYER_ART_RADIUS]);
  const artBorderWidth = interp([0, 1], [MINI_ART_BORDER / miniArtScaleValue, 0.5]);
  const artBorderColor = interp(
    [0, 1],
    [theme.miniArtBorder, expandedOnDark ? "rgba(255,255,255,0.3)" : "rgba(0,0,0,0.2)"],
  );

  const zoomLeft = Animated.add(artLeft, 8);
  const zoomTop = Animated.add(artTop, 8);
  const zoomOpacity = interp([0.9, 1], [0, 1]);

  const contentInteractive = isOpen;
  const showVideoLayer = isVideo && !fullscreen && videoLayerReady;

  return (
    <View
      pointerEvents="box-none"
      collapsable={false}
      style={styles.root}
      onLayout={onRootLayout}
    >
      <View
        pointerEvents="box-none"
        collapsable={false}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: entranceActive
            ? insets.bottom + NAVBAR_BOTTOM_GAP + NAVBAR_HEIGHT
            : 0,
          overflow: entranceActive ? "hidden" : "visible",
        }}
      >
        <Animated.View
          pointerEvents="box-none"
          collapsable={false}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: SCREEN_H,
            transform: [{ translateY: enterTranslateY }],
          }}
        >
          <Animated.View
            pointerEvents="auto"
            style={[
              styles.miniContainer,
              {
                top: bgTop,
                bottom: bgBottom,
                left: bgSide,
                right: bgSide,
                borderRadius: bgRadius,
                borderWidth: miniBorderWidth,
                borderColor: miniBorderColor,
              } as any,
            ]}
          >
            <Animated.View
              pointerEvents="box-none"
              style={[
                StyleSheet.absoluteFill,
                { borderRadius: innerRadius, overflow: "hidden" },
              ]}
            >
              {/* glass background (mini player only) */}
              <Animated.View
                pointerEvents="none"
                style={[StyleSheet.absoluteFill, { opacity: miniBgOpacity }]}
              >
                {glassFrost > 0 && (
                  <BlurView
                    intensity={glassBlurIntensity}
                    tint={glass.blurTint}
                    {...(blurTargetRef
                      ? ({
                        blurMethod: "dimezisBlurView",
                        blurTarget: blurTargetRef,
                      } as any)
                      : {})}
                    style={StyleSheet.absoluteFill}
                  />
                )}
                <View style={[StyleSheet.absoluteFill, { backgroundColor: glassTint }]} />
              </Animated.View>

              {/* artwork colour (expanded player only) */}
              <Animated.View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  { borderRadius: innerRadius, overflow: "hidden" },
                ]}
              >
                <ColorFade color={artColor} opacity={colorOpacity} />
              </Animated.View>

              <Animated.View
                pointerEvents="box-none"
                style={[
                  styles.screenFrame,
                  { top: frameTop, left: frameLeft, width: SCREEN_W, height: SCREEN_H },
                ]}
                {...pan.panHandlers}
              >
                <View
                  collapsable={false}
                  style={[StyleSheet.absoluteFill, { zIndex: 0, elevation: 0 }]}
                  pointerEvents={sheetShown ? "auto" : "none"}
                />

                {/* mini bar content */}
                <Animated.View
                  pointerEvents={contentInteractive ? "none" : "box-none"}
                  style={[
                    styles.miniContent,
                    {
                      top: geo.miniTop,
                      height: MINI_HEIGHT,
                      opacity: miniContentOpacity,
                      transform: [{ translateY: miniContentY }],
                    },
                  ]}
                >
                  <TouchableOpacity
                    style={styles.songInfo}
                    activeOpacity={0.8}
                    onPress={expand}
                  >
                    <View
                      style={[
                        styles.artSpacer,
                        isVideo && { width: MINI_VIDEO_W, height: MINI_ART_SIZE },
                      ]}
                    />
                    <View style={styles.info}>
                      <Text numberOfLines={1} style={[styles.title, { color: miniText }]}>
                        {miniTitle}
                      </Text>
                      {displayArtist ? (
                        <Text numberOfLines={1} style={[styles.miniArtist, { color: theme.textSecondary }]}>
                          {displayArtist}
                        </Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handlePlayPause}
                    style={styles.btn}
                    activeOpacity={0.7}
                    hitSlop={8}
                  >
                    {isPlaying ? (
                      isRadio ? (
                        <RadioStopIcon size={MINI_PLAY_ICON_SIZE} color={miniText} />
                      ) : (
                        <PauseIcon size={MINI_PAUSE_ICON_SIZE} color={miniText} />
                      )
                    ) : (
                      <PlayIcon size={MINI_PLAY_ICON_SIZE} color={miniText} />
                    )}
                  </TouchableOpacity>

                  {isRadio ? null : (
                    <TouchableOpacity
                      onPress={handleNext}
                      disabled={!canGoNext}
                      style={[styles.btn, !canGoNext && styles.btnDisabled]}
                      activeOpacity={0.7}
                      hitSlop={8}
                    >
                      <ForwardIcon size={MINI_FORWARD_ICON_SIZE} color={miniText} />
                    </TouchableOpacity>
                  )}
                </Animated.View>

                {/* expanded player controls */}
                <Animated.View
                  pointerEvents={contentInteractive ? "box-none" : "none"}
                  style={[
                    styles.blockWrap,
                    {
                      top: geo.blockTop,
                      opacity: blockOpacity,
                      transform: [{ translateY: blockY }],
                    },
                  ]}
                >
                  {isRadio ? (
                    <RadioExpandedPreview
                      title={radioNow?.title || radioLabel}
                      subtitle={radioNow?.artist?.trim() || ""}
                      isPlaying={isPlaying}
                      onTogglePlay={handlePlayPause}
                      onOpenOptions={() => setShowOptions(true)}
                      onCast={() => { }}
                      onOpenQueue={() => { }}
                      height={Math.max(0, SCREEN_H - geo.blockTop)}
                      bottomInset={insets.bottom}
                    />
                     ) : (
                    <ExpandedPreview
                      itemKey={itemKey}
                      isVideo={isVideo}
                      title={displayTitle}
                      artist={displayArtist}
                      isPlaying={isPlaying}
                      isFav={isFav}
                      onToggleFav={onToggleFavAny}
                      onOpenAlbum={isVideo ? undefined : openAlbum}
                      onOpenOptions={() => setShowOptions(true)}
                      playPause={handlePlayPause}
                      next={handleNext}
                      prev={handlePrev}
                      seek={handleSeek}
                      position={
                        isVideo
                          ? useVideoBridge.getState().position ?? 0
                          : tpPosition
                      }
                      duration={
                        isVideo
                          ? useVideoBridge.getState().duration ??
                            (videoCurrent?.duration ?? 0)
                          : tpDuration > 0
                            ? tpDuration
                            : (song?.duration ?? 0)
                      }
                      onDark={expandedOnDark}
                      isRepeatOne={isRepeatOne}
                      onToggleRepeat={toggleRepeatOne}
                      onOpenQueue={() => setQueueOpen(true)}
                    />
                  )}
                </Animated.View>

                {/* artwork that morphs between mini and full size */}
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.artOverlay,
                    {
                      left: artLeft,
                      top: artTop,
                      width: artFixedSize,
                      height: artH,
                      borderRadius: artRadius,
                      borderWidth: artBorderWidth,
                      borderColor: artBorderColor,
                      transform: [{ scale: artTransform }],
                    },
                  ]}
                >
                  {isVideo ? (
                    <VideoArt
                      thumb={artworkUri}
                      width={artFixedSize}
                      height={artH}
                      expanded={isOpen}
                      showVideo={showVideoLayer}
                      player={videoPlayer}
                    />
                  ) : isRadio ? (
                    <RadioArt
                      uri={artworkUri}
                      name={radioStation?.name ?? displayTitle}
                      size={artFixedSize}
                    />
                  ) : (
                    <SmoothArt uri={artworkUri} size={artFixedSize} />
                  )}
                </Animated.View>

                {isVideo ? (
                  <Animated.View
                    pointerEvents={contentInteractive ? "box-none" : "none"}
                    style={[
                      styles.zoomWrap,
                      { left: zoomLeft, top: zoomTop, opacity: zoomOpacity },
                    ]}
                  >
                    <TouchableOpacity
                      onPress={() => {
                        setFsAnimated(true);
                        enterFullscreen();
                      }}
                      style={styles.zoomBtn}
                      activeOpacity={0.75}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <ExpandIcon size={18} color="#fff" />
                    </TouchableOpacity>
                  </Animated.View>
                ) : null}
              </Animated.View>
            </Animated.View>
          </Animated.View>
        </Animated.View>
      </View>

      {/* 3-dot menu (radio: no dark backdrop) */}
      <Sheet
        visible={showOptions}
        onClose={closeOptions}
        bg={theme.popupColour}
        clearBackdrop={isRadio}
      >
        <View style={styles.optionsSongRow}>
          <View
            style={[
              styles.optionsArtwork as ImageStyle,
              { borderColor: theme.border, overflow: "hidden" },
            ]}
          >
            {isRadio ? (
              <RadioArt uri={artworkUri} name={radioStation?.name ?? displayTitle} size={80} />
            ) : (
              <SmoothArt uri={artworkUri} size={80} />
            )}
          </View>

          <View style={styles.optionsSongInfo}>
            <Text style={[styles.optionsSongTitle, { color: theme.text }]} numberOfLines={1}>
              {sheetTitle}
            </Text>
            <Text
              style={[styles.optionsSongArtist, { color: theme.iconsColour }]}
              numberOfLines={1}
            >
              {sheetArtist}
            </Text>
            {!isVideo ? (
              <Text
                style={[styles.optionsSongMovie, { color: theme.textSecondary }]}
                numberOfLines={1}
              >
                {sheetMovie}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={[styles.optionsDivider, { backgroundColor: theme.border }]} />

        <View style={styles.optionsList}>
          {optionRows.map(([label, onPress]) => (
            <TouchableOpacity
              key={label}
              style={styles.optionRow}
              onPress={onPress}
              activeOpacity={0.7}
            >
              <Text style={[styles.optionLabel, { color: theme.text }]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </Sheet>

      {/* Add to playlist */}
      <Sheet visible={addToOpen} onClose={() => setAddToOpen(false)} bg={theme.popupColour}>
        <SheetTitle color={theme.text}>Add to playlist</SheetTitle>

        {playlists.length === 0 ? (
          <EmptyText color={theme.textSecondary}>You don't have any playlists yet.</EmptyText>
        ) : (
          <ScrollView style={{ maxHeight: 360 }}>
            {playlists.map((pl) => (
              <TouchableOpacity
                key={pl.id}
                style={[
                  styles.optionItem,
                  { borderBottomColor: theme.border, flexDirection: "row", alignItems: "center" },
                ]}
                onPress={() => addCurrentSongToPlaylist(pl)}
                activeOpacity={0.7}
              >
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 4,
                    backgroundColor: (theme as any).surfaceAlt ?? theme.border,
                    alignItems: "center",
                    justifyContent: "center",
                    marginRight: 14,
                  }}
                >
                  <Text style={{ color: theme.textSecondary, fontSize: 18 }}>â™ª</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={[styles.optionLabel, { color: theme.text }]}>
                    {pl.name}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{
                      color: theme.textSecondary,
                      fontSize: 12,
                      fontFamily: SF.regular,
                      marginTop: 2,
                    }}
                  >
                    {pl.songs?.length ?? 0} {(pl.songs?.length ?? 0) === 1 ? "song" : "songs"}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        <CloseButton
          label="Cancel"
          color={theme.textSecondary}
          borderColor={theme.border}
          onPress={() => setAddToOpen(false)}
        />
      </Sheet>

      {/* Queue */}
      <Sheet
        visible={queueOpen}
        onClose={() => setQueueOpen(false)}
        bg={theme.popupColour}
        maxHeight={SCREEN_H * 0.7}
      >
        <SheetTitle color={theme.text}>
          Queue Â· {queueList.length} {queueList.length === 1 ? "song" : "songs"}
        </SheetTitle>

        {queueList.length === 0 ? (
          <EmptyText color={theme.textSecondary}>Queue is empty</EmptyText>
        ) : (
          <FlatList
            data={queueList}
            keyExtractor={(it: any, i: number) => String(it.id) + i}
            initialNumToRender={15}
            renderItem={({ item, index }: { item: any; index: number }) => (
              <TouchableOpacity
                style={[styles.optionItem, { borderBottomColor: theme.border }]}
                activeOpacity={0.7}
                onPress={() => {
                  void loadAndPlay(queueList, index);
                  setQueueOpen(false);
                }}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.optionLabel,
                    { color: index === currentIndex ? "#f92c47" : theme.text },
                  ]}
                >
                  {item.title || "Untitled"}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{
                    color: theme.textSecondary,
                    fontSize: 12,
                    fontFamily: SF.regular,
                    marginTop: 2,
                  }}
                >
                  {item.artist}
                </Text>
              </TouchableOpacity>
            )}
          />
        )}

        <CloseButton
          label="Close"
          color={theme.textSecondary}
          borderColor={theme.border}
          onPress={() => setQueueOpen(false)}
        />
      </Sheet>

      <SleepTimerSheet
        visible={showSleep}
        onClose={() => setShowSleep(false)}
        onStart={sleep.start}
        onCancelTimer={sleep.cancel}
        remainingSec={sleep.remainingSec}
        colors={{
          surface: theme.popupColour,
          text: theme.text,
          textSecondary: theme.textSecondary,
          border: theme.border,
        }}
      />

      {/* Video fullscreen */}
      <Modal
        visible={fullscreen && isVideo}
        animationType={fsAnimated ? "fade" : "none"}
        onShow={handleFsShow}
        statusBarTranslucent
        navigationBarTranslucent
        transparent
        supportedOrientations={[
          "portrait",
          "portrait-upside-down",
          "landscape",
          "landscape-left",
          "landscape-right",
        ]}
        onRequestClose={() => void exitFullscreen()}
      >
        <StatusBar hidden />
        <FullscreenPlayer
          title={displayTitle}
          artist={displayArtist}
          thumbUri={artworkUri}
          onClose={() => void exitFullscreen()}
          onCollapse={() => void exitFullscreen()}
        />
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
    elevation: 999,
  },
  miniContainer: {
    position: "absolute",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
    backgroundColor: "transparent",
  },
  screenFrame: { position: "absolute", elevation: 0 },
  miniContent: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: MINI_ART_LEFT,
    paddingRight: 16 + MINI_SIDE_MARGIN,
    zIndex: 3,
    elevation: 0,
  },
  blockWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 10,
    elevation: 12,
  },
  songInfo: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
  },
  artSpacer: { width: MINI_ART_SIZE, height: MINI_ART_SIZE },
  info: { flex: 1, minWidth: 0, marginLeft: 12, marginRight: 8 },
title: {
  ...sfFont(SF.regular, "600"),
  fontSize: 14,
  lineHeight: 17,
  letterSpacing: 0.1,
  includeFontPadding: false,
},
miniArtist: {
  ...sfFont(SF.regular, "400"),
  fontSize: 12,
  lineHeight: 15,
  marginTop: 0,
  includeFontPadding: false,
},
  btn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 4,
  },
  btnDisabled: { opacity: 0.3 },
  artOverlay: {
    position: "absolute",
    backgroundColor: "#1c1c1e",
    overflow: "hidden",
    zIndex: 2,
  },
  zoomWrap: { position: "absolute", zIndex: 4 },
  zoomBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },

  // popups
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  optionsSheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingTop: 18,
    paddingBottom: 24,
    paddingHorizontal: 16,
  },
  optionsSongRow: { flexDirection: "row", alignItems: "center", marginBottom: 14 },
  optionsArtwork: {
    width: 80,
    height: 80,
    borderRadius: 8,
      borderWidth: 0.7,
  },
  optionsSongInfo: { flex: 1, minWidth: 0, marginLeft: 14 },
  optionsSongTitle: { fontSize: 16, ...sfFont(SF.regular, "600"), letterSpacing: 0.1 },
  optionsSongArtist: { fontSize: 13, marginTop: 3, ...sfFont(SF.regular, "500") },
  optionsSongMovie: { fontSize: 12, marginTop: 3, ...sfFont(SF.regular, "400") },
  optionsDivider: { height: StyleSheet.hairlineWidth, marginBottom: 4 },
  optionsList: { marginTop: 2 },
  optionRow: { paddingVertical: 14, paddingHorizontal: 4 },
  optionLabel: { fontSize: 15, ...sfFont(SF.regular, "500"), letterSpacing: 0.1 },
  optionItem: {
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  cancelButton: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    alignItems: "center",
  },
  cancelText: { fontSize: 15, ...sfFont(SF.regular, "500") },
});