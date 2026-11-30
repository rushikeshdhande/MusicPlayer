import React, {
  memo,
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
  Animated,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Image,
  Dimensions,
  Keyboard,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Svg, { Path } from "react-native-svg";

import Header from "./Header";
import TopStatusGlass from "./TopStatusGlass";
import { useTheme } from "../core/hooks/useTheme";
import { showToast } from "../core/utils/toast";

import {
  RadioStation,
  getHindiRadio,
  getBollywoodRadio,
  searchRadio,
} from "../core/services/radio/radioApi";

import { usePlayerStore } from "../core/stores/playerStore";
import { useRadioStore } from "../core/stores/radioStore";
import {
  startRadioStation,
  toggleRadioPlayback,
} from "../core/services/radio/radioPlayer";

import { RadioArt } from "./RadioExpanded";

/* ───────────── ASSETS ───────────── */
const ICON_PLAY = require("../../assets/apple/playicon.png");
const ICON_PAUSE = require("../../assets/apple/pause_icon_transparent.png");

type Category = "Hindi" | "Bollywood";

const DEFAULT_COLORS = {
  background: "#000000",
  card: "#1c1c1e",
  border: "#2c2c2e",
  text: "#ffffff",
  textSecondary: "#8e8e93",
  accent: "#fa243c",
};

const CATEGORIES: Category[] = ["Hindi", "Bollywood"];

/* ───────────── GEOMETRY ───────────── */
const SCREEN_W = Dimensions.get("window").width;
const PAGE_PADDING = 20;
const CARD_W = Math.round(SCREEN_W * 0.72);
const CARD_GAP = 14;
const ROW_ART = 56;
const FEATURED_COUNT = 8;

const PULL_THRESHOLD = 55;
const SEARCH_BAR_H = 46;
const SEARCH_ANIM_MS = 220;
const SEARCH_DEBOUNCE = 350;

const STORAGE_RADIO_PINNED = "@radio_pinned";
const STORAGE_RADIO_FAVS = "@radio_favourites";
const STORAGE_PLAYLISTS = "@library_playlists";

/* ───────────── ICONS ───────────── */
const PinIcon = ({ size = 24, color = "#fff" }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="-0.4 -0.8 68.4 68.4">
    <Path
      fill={color}
      d="M32.2 62c.6 0 2.3-3.3 2.3-7.3v-14h-4.6v14c0 4 1.7 7.3 2.3 7.3M16 42.8h32.4c2.3 0 3.8-1.5 3.8-3.7 0-7.5-8.5-15.1-20-15.1s-20 7.6-20 15.1c0 2.2 1.5 3.7 3.8 3.7m1-4c-.5 0-.8-.2-.7-1 .5-4.6 6.5-10 15.9-10s15.3 5.4 15.9 10c0 .8-.2 1-.8 1zm-1.5-34a4 4 0 0 0 1 2.5c1.3 1.7 4.4 4.1 7.6 6.3l-1 13.5h4.2l1-15.4c0-.4 0-.5-.3-.7-4-2-7-4.3-7-4.8-.3-.3 0-.5.2-.5h22c.2 0 .5.2.3.5a25 25 0 0 1-7.1 4.8c-.2.2-.3.3-.2.7L37 27h4l-.9-13.5a37 37 0 0 0 7.7-6.3 4 4 0 0 0 1-2.5c0-1.6-1.2-2.7-3-2.7H18.5c-1.8 0-3 1.1-3 2.7Z"
    />
  </Svg>
);

const HeartIcon = ({
  size = 24,
  color = "#fff",
  filled = false,
}: {
  size?: number;
  color?: string;
  filled?: boolean;
}) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path
      fill={filled ? color : "none"}
      stroke={color}
      strokeWidth={2}
      d="M12 21s-7.5-4.9-9.5-9.5C1.3 8.4 3.2 5 6.5 5c2 0 3.5 1.2 4.5 2.5C12 6.2 13.5 5 15.5 5c3.3 0 5.2 3.4 4 6.5C19.5 16.1 12 21 12 21z"
    />
  </Svg>
);

const PlaylistIcon = ({ size = 22, color = "#fff" }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      d="M4 6h12M4 11h12M4 16h7M18 14v6M15 17h6"
    />
  </Svg>
);

const SearchIcon = ({ size = 18, color = "#8e8e93" }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path
      fill="none"
      stroke={color}
      strokeWidth={2.4}
      strokeLinecap="round"
      d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4"
    />
  </Svg>
);

const MoreIcon = ({ size = 20, color = "#8e8e93" }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path
      fill={color}
      d="M5 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm7 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm7 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"
    />
  </Svg>
);

/* ───────────── HELPERS ───────────── */
const stationKey = (s: RadioStation) => s.stationuuid;

const stationSubtitle = (s: RadioStation) => {
  const tag = (s.tags ?? "").split(",")[0]?.trim();
  return s.language || tag || "Live radio";
};

/**
 * LIVE FILTER
 * - must have a stream url
 * - radio-browser flags working streams with lastcheckok = 1
 */
const isLiveStation = (s: any) => {
  if (!s) return false;
  if (!s.stationuuid || !s.name?.trim()) return false;
  if (!(s.url_resolved || s.url)) return false;
  if (s.lastcheckok !== undefined && Number(s.lastcheckok) !== 1) return false;
  return true;
};

const cleanLive = (list: RadioStation[]) => {
  const seenId = new Set<string>();
  const seenName = new Set<string>();
  const out: RadioStation[] = [];
  for (const s of list ?? []) {
    if (!isLiveStation(s)) continue;
    const nameKey = s.name.trim().toLowerCase();
    if (seenId.has(s.stationuuid) || seenName.has(nameKey)) continue;
    seenId.add(s.stationuuid);
    seenName.add(nameKey);
    out.push(s);
  }
  return out;
};

const sortStations = (
  list: RadioStation[],
  pinned: Record<string, boolean>,
  favs: Record<string, boolean>,
) =>
  [...list].sort((a, b) => {
    const pa = pinned[stationKey(a)] ? 1 : 0;
    const pb = pinned[stationKey(b)] ? 1 : 0;
    if (pa !== pb) return pb - pa;
    const fa = favs[stationKey(a)] ? 1 : 0;
    const fb = favs[stationKey(b)] ? 1 : 0;
    if (fa !== fb) return fb - fa;
    return (a.name ?? "").localeCompare(b.name ?? "", undefined, {
      sensitivity: "base",
    });
  });

/* ───────────── PLAY BUTTON ───────────── */
const PlayButton = memo(function PlayButton({
  playing,
  size = 40,
  filled = false,
  accent,
  onPress,
}: {
  playing: boolean;
  size?: number;
  filled?: boolean;
  accent: string;
  onPress: () => void;
}) {
  const icon = Math.round(size * 0.5);
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: filled ? accent : "rgba(255,255,255,0.1)",
      }}
    >
      <Image
        source={playing ? ICON_PAUSE : ICON_PLAY}
        resizeMode="contain"
        style={{
          width: icon,
          height: icon,
          tintColor: filled ? "#ffffff" : accent,
          marginLeft: playing ? 0 : 2,
        }}
      />
    </TouchableOpacity>
  );
});

/* ───────────── EQUALIZER (only when really playing) ───────────── */
const EqBars = memo(function EqBars({ color }: { color: string }) {
  const a = useRef(new Animated.Value(0.4)).current;
  const b = useRef(new Animated.Value(0.8)).current;
  const c = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    const loop = (v: Animated.Value, lo: number, hi: number, ms: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: hi, duration: ms, useNativeDriver: true }),
          Animated.timing(v, { toValue: lo, duration: ms, useNativeDriver: true }),
        ]),
      );
    const l1 = loop(a, 0.25, 1, 380);
    const l2 = loop(b, 0.3, 1, 460);
    const l3 = loop(c, 0.2, 1, 340);
    l1.start();
    l2.start();
    l3.start();
    return () => {
      l1.stop();
      l2.stop();
      l3.stop();
    };
  }, [a, b, c]);

  const bar = (v: Animated.Value) => (
    <Animated.View
      style={{
        width: 3,
        height: 16,
        borderRadius: 2,
        backgroundColor: color,
        transform: [{ scaleY: v }],
      }}
    />
  );

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "flex-end",
        gap: 3,
        height: 16,
        width: 15,
      }}
    >
      {bar(a)}
      {bar(b)}
      {bar(c)}
    </View>
  );
});

/* ───────────── FEATURED CARD (big, Apple Music style) ───────────── */
type CardProps = {
  item: RadioStation;
  playing: boolean;
  selected: boolean;
  onPlay: (s: RadioStation) => void;
  onMore: (s: RadioStation) => void;
  styles: any;
  accent: string;
};

const FeaturedCard = memo(
  function FeaturedCard({ item, playing, selected, onPlay, onMore, styles, accent }: CardProps) {
    return (
      <TouchableOpacity
        activeOpacity={0.9}
        style={styles.card}
        onPress={() => onPlay(item)}
        onLongPress={() => onMore(item)}
        delayLongPress={350}
      >
        <View style={styles.cardArt}>
          <RadioArt uri={item.favicon} name={item.name} size={CARD_W} />
          <View style={styles.cardShade} />
          <View style={styles.cardLive}>
            <View style={styles.cardLiveDot} />
            <Text style={styles.cardLiveText}>LIVE</Text>
          </View>
          <View style={styles.cardPlay}>
            <PlayButton
              playing={playing}
              size={42}
              filled
              accent={accent}
              onPress={() => onPlay(item)}
            />
          </View>
        </View>
        <Text
          numberOfLines={1}
          style={[styles.cardTitle, selected && { color: accent }]}
        >
          {item.name}
        </Text>
        <Text numberOfLines={1} style={styles.cardSub}>
          {stationSubtitle(item)}
        </Text>
      </TouchableOpacity>
    );
  },
  (a, b) =>
    a.item === b.item &&
    a.playing === b.playing &&
    a.selected === b.selected &&
    a.styles === b.styles,
);

/* ───────────── STATION ROW (list) ───────────── */
type RowProps = {
  item: RadioStation;
  selected: boolean;
  playing: boolean;
  isPinned: boolean;
  isFav: boolean;
  onPlay: (s: RadioStation) => void;
  onMore: (s: RadioStation) => void;
  styles: any;
  accent: string;
  secondary: string;
};

const StationRow = memo(
  function StationRow({
    item,
    selected,
    playing,
    isPinned,
    isFav,
    onPlay,
    onMore,
    styles,
    accent,
    secondary,
  }: RowProps) {
    return (
      <TouchableOpacity
        activeOpacity={0.7}
        style={styles.row}
        onPress={() => onPlay(item)}
        onLongPress={() => onMore(item)}
        delayLongPress={350}
      >
        <View style={styles.rowArt}>
          <RadioArt uri={item.favicon} name={item.name} size={ROW_ART} />
        </View>

        <View style={styles.rowBody}>
          <View style={styles.rowTitleLine}>
            {playing ? (
              <View style={{ marginRight: 8 }}>
                <EqBars color={accent} />
              </View>
            ) : null}
            <Text
              numberOfLines={1}
              style={[styles.rowTitle, selected && { color: accent }, { flexShrink: 1 }]}
            >
              {item.name}
            </Text>
            {isPinned ? <Text style={styles.rowTag}>  ★</Text> : null}
            {!isPinned && isFav ? <Text style={styles.rowTag}>  ♥</Text> : null}
          </View>
          <Text numberOfLines={1} style={styles.rowSub}>
            Live · {stationSubtitle(item)}
          </Text>
        </View>

        <PlayButton
          playing={playing}
          size={34}
          accent={accent}
          onPress={() => onPlay(item)}
        />
        <TouchableOpacity
          onPress={() => onMore(item)}
          hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
          style={styles.rowMore}
        >
          <MoreIcon color={secondary} />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  },
  (a, b) =>
    a.item === b.item &&
    a.selected === b.selected &&
    a.playing === b.playing &&
    a.isPinned === b.isPinned &&
    a.isFav === b.isFav &&
    a.styles === b.styles,
);

// ============================================================================
export default function RadioScreen() {
  const insets = useSafeAreaInsets();

  const themeRaw = useTheme() as any;
  const base =
    themeRaw && typeof themeRaw === "object" && themeRaw.background
      ? themeRaw
      : themeRaw?.colors && typeof themeRaw.colors === "object"
        ? themeRaw.colors
        : themeRaw?.theme && typeof themeRaw.theme === "object"
          ? themeRaw.theme
          : {};

  const COLORS = useMemo(() => ({ ...DEFAULT_COLORS, ...base }), [themeRaw]);
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);

  const [category, setCategory] = useState<Category>("Hindi");
  const [stations, setStations] = useState<RadioStation[]>([]);
  const [deadIds, setDeadIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  /* pull-down search */
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [query, setQuery] = useState("");
  const searchAnim = useRef(new Animated.Value(0)).current;
  const searchInputRef = useRef<TextInput>(null);
  const revealGuard = useRef(false);

  const [pinned, setPinned] = useState<Record<string, boolean>>({});
  const [favs, setFavs] = useState<Record<string, boolean>>({});

  const [actionStation, setActionStation] = useState<RadioStation | null>(null);
  const [addToOpen, setAddToOpen] = useState(false);
  const [playlists, setPlaylists] = useState<any[]>([]);

  const radioStation = useRadioStore((s) => s.station);
  const playerPlaying = usePlayerStore((s: any) => s.isPlaying);
  const playingId = radioStation?.stationuuid ?? null;
  const isPlaying = !!radioStation && !!playerPlaying;

  const scrollY = useMemo(() => new Animated.Value(0), []);

  const cache = useRef<Record<string, RadioStation[]>>({});
  const reqId = useRef(0);

  /* debounce */
  useEffect(() => {
    const t = setTimeout(() => setQuery(searchText.trim()), SEARCH_DEBOUNCE);
    return () => clearTimeout(t);
  }, [searchText]);

  /* hydrate pin / fav */
  useEffect(() => {
    (async () => {
      try {
        const [pinRaw, favRaw] = await Promise.all([
          AsyncStorage.getItem(STORAGE_RADIO_PINNED),
          AsyncStorage.getItem(STORAGE_RADIO_FAVS),
        ]);
        if (pinRaw) setPinned(JSON.parse(pinRaw));
        if (favRaw) setFavs(JSON.parse(favRaw));
      } catch (e) {
        console.log("[Radio] hydrate pin/fav failed:", e);
      }
    })();
  }, []);

  const persistPinned = useCallback(async (next: Record<string, boolean>) => {
    try {
      await AsyncStorage.setItem(STORAGE_RADIO_PINNED, JSON.stringify(next));
    } catch {}
  }, []);

  const persistFavs = useCallback(async (next: Record<string, boolean>) => {
    try {
      await AsyncStorage.setItem(STORAGE_RADIO_FAVS, JSON.stringify(next));
    } catch {}
  }, []);

  const loadPlaylists = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_PLAYLISTS);
      setPlaylists(raw ? JSON.parse(raw) : []);
    } catch {
      setPlaylists([]);
    }
  }, []);

  /* load stations — ONLY LIVE ones are kept.
     (Bollywood tab = only "Bollywood 2010's", filtered inside radioApi.ts) */
  const loadStations = useCallback(
    async (force = false) => {
      const id = ++reqId.current;
      const cacheKey = query ? `q:${query}` : `c:${category}`;

      if (!force && cache.current[cacheKey]) {
        setStations(cache.current[cacheKey]);
        setError("");
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        let raw: RadioStation[] = [];
        if (query) raw = await searchRadio(query);
        else if (category === "Hindi") raw = await getHindiRadio();
        else raw = await getBollywoodRadio();

        if (id !== reqId.current) return;
        const live = cleanLive(raw);
        cache.current[cacheKey] = live;
        setStations(live);
      } catch (e: any) {
        if (id !== reqId.current) return;
        setStations([]);
        setError(e?.message || "Unable to load radio stations.");
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    },
    [category, query],
  );

  useEffect(() => {
    loadStations();
  }, [loadStations]);

  /* search show / hide */
  const openSearch = useCallback(() => {
    if (searchVisible || revealGuard.current) return;
    revealGuard.current = true;
    setSearchVisible(true);
    Animated.timing(searchAnim, {
      toValue: 1,
      duration: SEARCH_ANIM_MS,
      useNativeDriver: false,
    }).start(() => {
      revealGuard.current = false;
      searchInputRef.current?.focus();
    });
  }, [searchVisible, searchAnim]);

  const closeSearch = useCallback(() => {
    Keyboard.dismiss();
    searchInputRef.current?.blur();
    Animated.timing(searchAnim, {
      toValue: 0,
      duration: SEARCH_ANIM_MS,
      useNativeDriver: false,
    }).start(() => {
      setSearchVisible(false);
      setSearchText("");
      setQuery("");
    });
  }, [searchAnim]);

  const onScrollNative = useCallback(
    (e: any) => {
      const y = e.nativeEvent.contentOffset.y;
      if (!searchVisible && y < -PULL_THRESHOLD) openSearch();
    },
    [searchVisible, openSearch],
  );

  const onScrollEndDrag = useCallback(
    (e: any) => {
      const y = e.nativeEvent.contentOffset.y;
      const vy = e.nativeEvent.velocity?.y ?? 0;
      if (!searchVisible && y <= 2 && vy > 0.6) openSearch();
    },
    [searchVisible, openSearch],
  );

  /* play — if the stream is dead, hide the station */
  const playStation = useCallback(
    async (station: RadioStation) => {
      try {
        if (playingId === station.stationuuid) {
          await toggleRadioPlayback();
          return;
        }
        await startRadioStation(station);
      } catch (e: any) {
        console.log("[Radio] Playback failed:", e);
        setDeadIds((prev) => ({ ...prev, [station.stationuuid]: true }));
        showToast("Station is offline right now");
      }
    },
    [playingId],
  );

  const togglePin = useCallback(
    (station: RadioStation) => {
      const key = stationKey(station);
      setPinned((prev) => {
        const next = { ...prev, [key]: !prev[key] };
        if (!next[key]) delete next[key];
        persistPinned(next);
        showToast(next[key] ? "Pinned to top" : "Unpinned");
        return next;
      });
    },
    [persistPinned],
  );

  const toggleFav = useCallback(
    (station: RadioStation) => {
      const key = stationKey(station);
      setFavs((prev) => {
        const next = { ...prev, [key]: !prev[key] };
        if (!next[key]) delete next[key];
        persistFavs(next);
        showToast(next[key] ? "Added to Favourites" : "Removed from Favourites");
        return next;
      });
    },
    [persistFavs],
  );

  const addStationToPlaylist = useCallback(
    async (target: any, station: RadioStation) => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_PLAYLISTS);
        const all: any[] = raw ? JSON.parse(raw) : [];
        const already = (target.songs ?? []).some(
          (s: any) => s.id === `radio:${station.stationuuid}`,
        );
        if (already) {
          showToast(`Already in "${target.name}"`);
          setAddToOpen(false);
          return;
        }
        const radioAsSong = {
          id: `radio:${station.stationuuid}`,
          title: station.name,
          artist: station.language || station.tags || "Live Radio",
          album: "Live Radio",
          artwork: station.favicon ?? null,
          uri: station.url_resolved || station.url,
          isRadio: true,
          radioStation: station,
        };
        const updated = all.map((p) =>
          p.id === target.id
            ? {
                ...p,
                songs: [...(p.songs ?? []), radioAsSong],
                updatedAt: Date.now(),
                artwork: p.artwork ?? station.favicon ?? null,
              }
            : p,
        );
        await AsyncStorage.setItem(STORAGE_PLAYLISTS, JSON.stringify(updated));
        setPlaylists(updated);
        setAddToOpen(false);
        showToast(`Added to "${target.name}"`);
      } catch (e) {
        console.log("[Radio] add to playlist failed:", e);
        showToast("Could not add to playlist");
      }
    },
    [],
  );

  /* live-only + sorted */
  const sortedStations = useMemo(
    () =>
      sortStations(
        stations.filter((s) => !deadIds[s.stationuuid]),
        pinned,
        favs,
      ),
    [stations, deadIds, pinned, favs],
  );

  const featured = useMemo(
    () => (query ? [] : sortedStations.slice(0, FEATURED_COUNT)),
    [sortedStations, query],
  );

  const openActions = useCallback(
    (station: RadioStation) => {
      setActionStation(station);
      loadPlaylists();
    },
    [loadPlaylists],
  );

  const renderStation = useCallback(
    ({ item }: { item: RadioStation }) => {
      const selected = playingId === item.stationuuid;
      return (
        <StationRow
          item={item}
          selected={selected}
          playing={selected && isPlaying}
          isPinned={!!pinned[stationKey(item)]}
          isFav={!!favs[stationKey(item)]}
          onPlay={playStation}
          onMore={openActions}
          styles={styles}
          accent={COLORS.accent}
          secondary={COLORS.textSecondary}
        />
      );
    },
    [playingId, isPlaying, pinned, favs, playStation, openActions, styles, COLORS.accent, COLORS.textSecondary],
  );

  const renderFeatured = useCallback(
    ({ item }: { item: RadioStation }) => {
      const selected = playingId === item.stationuuid;
      return (
        <FeaturedCard
          item={item}
          selected={selected}
          playing={selected && isPlaying}
          onPlay={playStation}
          onMore={openActions}
          styles={styles}
          accent={COLORS.accent}
        />
      );
    },
    [playingId, isPlaying, playStation, openActions, styles, COLORS.accent],
  );

  const keyExtractor = useCallback((s: RadioStation) => s.stationuuid, []);

  const searchTranslateY = searchAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-SEARCH_BAR_H - 8, 0],
  });
  const searchOpacity = searchAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });
  const searchPad = searchAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, SEARCH_BAR_H + 8],
  });

  /* ───────────── LIST HEADER ───────────── */
  const listHeader = (
    <View>
      {/* category pills */}
      <View style={styles.categoryList}>
        {CATEGORIES.map((item) => {
          const selected = category === item && !query;
          return (
            <TouchableOpacity
              key={item}
              activeOpacity={0.8}
              onPress={() => {
                if (searchVisible) closeSearch();
                setCategory(item);
              }}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                {item}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* featured live carousel */}
      {!loading && !error && featured.length > 0 ? (
        <View style={{ marginBottom: 8 }}>
          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>Featured Live</Text>
          </View>
          <FlatList
            horizontal
            data={featured}
            keyExtractor={keyExtractor}
            renderItem={renderFeatured}
            showsHorizontalScrollIndicator={false}
            snapToInterval={CARD_W + CARD_GAP}
            decelerationRate="fast"
            snapToAlignment="start"
            ItemSeparatorComponent={() => <View style={{ width: CARD_GAP }} />}
            contentContainerStyle={{ paddingHorizontal: PAGE_PADDING }}
            style={{ marginHorizontal: -PAGE_PADDING }}
            extraData={[playingId, isPlaying]}
          />
        </View>
      ) : null}

      {/* list title */}
      <View style={[styles.sectionRow, { marginTop: 18 }]}>
        <Text style={styles.sectionTitle}>
          {query ? "Results" : `${category} Stations`}
        </Text>
        <TouchableOpacity onPress={() => loadStations(true)}>
          <Text style={styles.refreshText}>Refresh</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const listEmpty = loading ? (
    <View style={styles.messageContainer}>
      <ActivityIndicator size="large" color={COLORS.accent} />
      <Text style={styles.messageText}>Finding live stations…</Text>
    </View>
  ) : error ? (
    <View style={styles.messageContainer}>
      <Text style={styles.errorText}>{error}</Text>
      <TouchableOpacity onPress={() => loadStations(true)}>
        <Text style={styles.retryText}>Try again</Text>
      </TouchableOpacity>
    </View>
  ) : (
    <View style={styles.messageContainer}>
      <Text style={styles.messageText}>
        No live stations found. Try another category.
      </Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <Header title="Radio" scrollY={scrollY} />

      {/* floating search bar */}
      <Animated.View
        pointerEvents={searchVisible ? "auto" : "none"}
        style={[
          styles.searchFloat,
          {
            top: 75 + insets.top,
            opacity: searchOpacity,
            transform: [{ translateY: searchTranslateY }],
          },
        ]}
      >
        <View style={styles.searchBox}>
          <SearchIcon color={COLORS.textSecondary} />
          <TextInput
            ref={searchInputRef}
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Search live stations"
            placeholderTextColor={COLORS.textSecondary}
            style={styles.searchInput}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            selectionColor={COLORS.accent}
          />
          <TouchableOpacity
            onPress={closeSearch}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Text style={styles.clearText}>×</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>

      <Animated.FlatList
        data={loading || error ? [] : sortedStations}
        keyExtractor={keyExtractor}
        renderItem={renderStation}
        extraData={[playingId, isPlaying, pinned, favs]}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        ListFooterComponent={<View style={{ height: 30 }} />}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Animated.add(75 + insets.top, searchPad) as unknown as number,
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: false, listener: onScrollNative },
        )}
        onScrollEndDrag={onScrollEndDrag}
        scrollEventThrottle={16}
        initialNumToRender={14}
        maxToRenderPerBatch={14}
        windowSize={9}
        removeClippedSubviews
        bounces
        alwaysBounceVertical
      />

      <TopStatusGlass />

      {/* ACTION SHEET */}
      <Modal
        visible={!!actionStation && !addToOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setActionStation(null)}
      >
        <View style={styles.modalRoot}>
          <Pressable style={styles.backdrop} onPress={() => setActionStation(null)} />

          <View style={styles.popupSheet}>
            <View style={styles.grabber} />

            {actionStation ? (
              <View style={styles.popupHeader}>
                <View style={styles.popupArtWrap}>
                  <RadioArt
                    uri={actionStation.favicon}
                    name={actionStation.name}
                    size={72}
                  />
                </View>
                <View style={styles.popupHeaderText}>
                  <Text style={styles.popupTitle} numberOfLines={1}>
                    {actionStation.name}
                  </Text>
                  <Text style={styles.popupSubtitle} numberOfLines={1}>
                    Live · {stationSubtitle(actionStation)}
                  </Text>
                </View>
              </View>
            ) : null}

            <View style={styles.popupDivider} />

            <TouchableOpacity
              style={styles.popupRowWithIcon}
              onPress={() => {
                const st = actionStation;
                setActionStation(null);
                if (st) togglePin(st);
              }}
            >
              <PinIcon size={22} color={COLORS.accent} />
              <Text style={styles.popupRowText}>
                {actionStation && pinned[stationKey(actionStation)]
                  ? "Unpin station"
                  : "Pin station on top"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.popupRowWithIcon}
              onPress={() => {
                const st = actionStation;
                setActionStation(null);
                if (st) toggleFav(st);
              }}
            >
              <HeartIcon
                size={22}
                color={COLORS.accent}
                filled={!!actionStation && !!favs[stationKey(actionStation)]}
              />
              <Text style={styles.popupRowText}>
                {actionStation && favs[stationKey(actionStation)]
                  ? "Remove from Favourites"
                  : "Add to Favourites"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.popupRowWithIcon}
              onPress={() => setAddToOpen(true)}
            >
              <PlaylistIcon size={22} color={COLORS.accent} />
              <Text style={styles.popupRowText}>Add to Playlist</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ADD TO PLAYLIST */}
      <Modal
        visible={addToOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAddToOpen(false)}
      >
        <View style={styles.modalRoot}>
          <Pressable style={styles.backdrop} onPress={() => setAddToOpen(false)} />
          <View style={styles.popupSheet}>
            <View style={styles.grabber} />
            <Text style={[styles.popupTitle, { marginBottom: 12 }]}>Add to playlist</Text>

            {playlists.length === 0 ? (
              <Text style={styles.noPlaylists}>You don't have any playlists yet.</Text>
            ) : (
              <ScrollView style={{ maxHeight: 340 }}>
                {playlists.map((pl) => (
                  <TouchableOpacity
                    key={pl.id}
                    style={styles.playlistPick}
                    onPress={() => {
                      const st = actionStation;
                      if (st) addStationToPlaylist(pl, st);
                      setActionStation(null);
                    }}
                  >
                    <View style={styles.plIcon}>
                      <Text style={styles.plIconText}>♪</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.popupRowText} numberOfLines={1}>
                        {pl.name}
                      </Text>
                      <Text style={styles.popupSubtitle} numberOfLines={1}>
                        {pl.songs?.length ?? 0}{" "}
                        {(pl.songs?.length ?? 0) === 1 ? "item" : "items"}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => {
                setAddToOpen(false);
                setActionStation(null);
              }}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ============================================================================
const createStyles = (COLORS: any) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    content: { paddingHorizontal: PAGE_PADDING, paddingBottom: 120 },

    /* search */
    searchFloat: {
      position: "absolute",
      left: PAGE_PADDING,
      right: PAGE_PADDING,
      zIndex: 20,
      elevation: 20,
    },
    searchBox: {
      height: SEARCH_BAR_H,
      borderRadius: 12,
      backgroundColor: COLORS.card,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 12,
      gap: 8,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.border,
    },
    searchInput: { flex: 1, color: COLORS.text, fontSize: 16, paddingVertical: 0 },
    clearText: {
      color: COLORS.textSecondary,
      fontSize: 24,
      lineHeight: 26,
      paddingHorizontal: 4,
    },

    /* chips */
    categoryList: { flexDirection: "row", gap: 8, marginBottom: 22 },
    chip: {
      paddingHorizontal: 18,
      paddingVertical: 8,
      borderRadius: 20,
      backgroundColor: COLORS.card,
    },
    chipSelected: { backgroundColor: COLORS.accent },
    chipText: { color: COLORS.textSecondary, fontSize: 14, fontWeight: "600" },
    chipTextSelected: { color: "#ffffff" },

    /* section headers */
    sectionRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 12,
    },
    sectionTitle: {
      color: COLORS.text,
      fontSize: 22,
      fontWeight: "700",
      letterSpacing: -0.3,
    },
    refreshText: { color: COLORS.accent, fontSize: 15, fontWeight: "500" },

    /* featured cards */
    card: { width: CARD_W },
    cardArt: {
      width: CARD_W,
      height: CARD_W,
      borderRadius: 14,
      overflow: "hidden",
      backgroundColor: COLORS.card,
    },
    cardShade: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      height: 90,
      backgroundColor: "rgba(0,0,0,0.38)",
    },
    cardLive: {
      position: "absolute",
      left: 12,
      bottom: 14,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      backgroundColor: COLORS.accent,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 8,
    },
    cardLiveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#fff" },
    cardLiveText: { color: "#fff", fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
    cardPlay: { position: "absolute", right: 12, bottom: 10 },
    cardTitle: {
      color: COLORS.text,
      fontSize: 16,
      fontWeight: "600",
      marginTop: 10,
    },
    cardSub: { color: COLORS.textSecondary, fontSize: 13, marginTop: 2 },

    /* rows */
    row: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: COLORS.border,
    },
    rowArt: {
      width: ROW_ART,
      height: ROW_ART,
      borderRadius: 8,
      overflow: "hidden",
      backgroundColor: COLORS.card,
    },
    rowBody: { flex: 1, marginLeft: 14, marginRight: 10, minWidth: 0 },
    rowTitleLine: { flexDirection: "row", alignItems: "center" },
    rowTitle: { color: COLORS.text, fontSize: 16, fontWeight: "500" },
    rowTag: { color: "#FFC107", fontSize: 12, fontWeight: "700" },
    rowSub: { color: COLORS.textSecondary, fontSize: 13, marginTop: 3 },
    rowMore: { marginLeft: 6, paddingHorizontal: 4, paddingVertical: 6 },

    /* messages */
    messageContainer: {
      minHeight: 150,
      alignItems: "center",
      justifyContent: "center",
      gap: 12,
    },
    messageText: { color: COLORS.textSecondary, fontSize: 14, textAlign: "center" },
    errorText: { color: "#ff6b6b", fontSize: 14, textAlign: "center" },
    retryText: { color: COLORS.accent, fontWeight: "700", fontSize: 15 },

    /* sheets */
    modalRoot: { flex: 1, justifyContent: "flex-end" },
    backdrop: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    popupSheet: {
      backgroundColor: COLORS.card,
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 36,
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
    },
    grabber: {
      alignSelf: "center",
      width: 38,
      height: 5,
      borderRadius: 3,
      backgroundColor: "#48484a",
      marginBottom: 16,
    },
    popupHeader: { flexDirection: "row", alignItems: "center", marginBottom: 14 },
    popupArtWrap: {
      width: 72,
      height: 72,
      borderRadius: 12,
      overflow: "hidden",
      backgroundColor: "#2c2c2e",
    },
    popupHeaderText: { flex: 1, marginLeft: 14 },
    popupTitle: { color: COLORS.text, fontSize: 18, fontWeight: "700" },
    popupSubtitle: { color: COLORS.textSecondary, fontSize: 13, marginTop: 2 },
    popupDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: COLORS.border,
      marginBottom: 4,
    },
    popupRowWithIcon: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 14,
      paddingHorizontal: 4,
      gap: 16,
    },
    popupRowText: { color: COLORS.text, fontSize: 16, fontWeight: "400" },
    noPlaylists: {
      color: COLORS.textSecondary,
      fontSize: 14,
      paddingVertical: 20,
      textAlign: "center",
    },
    playlistPick: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 12,
      gap: 14,
    },
    plIcon: {
      width: 44,
      height: 44,
      borderRadius: 9,
      backgroundColor: "#2c2c2e",
      alignItems: "center",
      justifyContent: "center",
    },
    plIconText: { color: COLORS.textSecondary, fontSize: 18 },
    cancelButton: {
      marginTop: 8,
      paddingVertical: 14,
      alignItems: "center",
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: COLORS.border,
    },
    cancelText: { color: COLORS.accent, fontSize: 16, fontWeight: "600" },
  });