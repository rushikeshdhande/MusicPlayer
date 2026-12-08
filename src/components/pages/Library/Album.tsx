// src/screens/AlbumScreen.tsx
import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  RefreshControl,
  TouchableOpacity,
  Platform,
  Image,
  Pressable,
  Animated,
  Easing,
  Modal,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import {
  resolveDisplayArtist,
  
  UNKNOWN_ARTIST,
} from "../../../core/utils/cleanSiteName";
import { resolveArtistName } from "../../../core/utils/resolveArtist";   // â† Home.tsx uses this
import { REMOTE_ALBUMS } from "../../../core/services/api/remoteAlbums";
import { useTheme } from "../../../core/hooks/useTheme";
import { useMediaStore } from "../../../core/stores/mediaStore";
import { useMediaScanner } from "../../../core/hooks/useMediaScanner";
import { useAudioPlayer } from "../../../core/hooks/useAudioPlayer";
import { useArtworkCache } from "../../../core/hooks/useArtworkCache";
import { showToast } from "../../../core/utils/toast";
import { PlayIcon, ShuffleIcon } from "../../../icons/Icons";

// âœ… Shared header (top bar + title + search)
import LibraryPageHeaders from "./LibraryPageHeaders";

// âœ… Shared centered loader
import { ScreenLoader } from "../../Loader";

import {
  AudioTags,
  getCachedTags,
  hasCachedTags,
  readAndCacheTags,
} from "../../../core/services/audioTags/tagService";
// } from "../../../core/services/audioTags/tagService";

const FONT = "sans-serif";
const ACTION_RADIUS = 26;
const ACTION_HEIGHT = 52;

const H_PAD = 12;
const GAP = 12;

// â”€â”€ Spacing + sheet settings (tweak these numbers) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Same gap is used for: Albums title â†’ search â†’ Play/Shuffle buttons.
const SECTION_GAP = 14;
const SHEET_RADIUS = 28;
const SHEET_ROW_HEIGHT = 56;

const MUSIC_DEFAULT_PNG = require("../../../../assets/images/musicdefault.png");
const LIST_ICON = require("../../../../assets/images/list.png");
const MORE_ICON = require("../../../../assets/apple/moreicon.png");

const UNKNOWN_ALBUM = "Untitled Album";

const TAG_CONCURRENCY = 12;
const TAG_WAIT_MS = 600;
const TAG_FLUSH_MS = 350; // how often tag results are pushed into state
const MIN_BOOT_LOADER_MS = 320;

// navigationBarTranslucent exists on newer React Native only; spreading it
// keeps older typings happy and older versions simply ignore it.
const MODAL_EXTRA: any =
  Platform.OS === "android" ? { navigationBarTranslucent: true } : {};

const EMPTY_SONGS: any[] = [];
const EMPTY_FAVS: any[] = [];

// â”€â”€ Filter / sort definitions â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
type FilterKey = "all" | "favourites";
type SortKey = "title" | "recent" | "artist" | "newest" | "oldest";
type MenuKey = "filter" | "sort";

interface MenuOption<T extends string> {
  key: T;
  label: string;
}

const FILTER_OPTIONS: MenuOption<FilterKey>[] = [
  { key: "all", label: "All Albums" },
  { key: "favourites", label: "Favourites" },
];

const SORT_OPTIONS: MenuOption<SortKey>[] = [
  { key: "title", label: "Title" },
  { key: "recent", label: "Recently Added" },
  { key: "artist", label: "Artist" },
  { key: "newest", label: "Newest First" },
  { key: "oldest", label: "Oldest First" },
];

// â”€â”€ Name cleaning (cached: same raw string is cleaned only once) â”€â”€â”€
const CLEAN_CACHE = new Map<string, string>();

const cleanName = (raw?: string | null, fallback = ""): string => {
  if (!raw) return fallback;
  const str = String(raw);
  let out = CLEAN_CACHE.get(str);
  if (out === undefined) {
    out = str
      .replace(/[\(\[\{<][^\)\]\}>]*[\)\]\}>]/g, " ")
      .replace(/\bwww\.[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi, " ")
      .replace(
        /\b[a-z0-9-]+\.(?:com|net|org|in|co|se|pk|info|me|cc|xyz|live|fm|io|app|tv|club|site|online)\b/gi,
        " ",
      )
      .replace(/[\s_\-â€“â€”|:@~â€¢Â·]+/g, " ")
      .trim();
    if (CLEAN_CACHE.size > 5000) CLEAN_CACHE.clear();
    CLEAN_CACHE.set(str, out);
  }
  return out || fallback;
};

const GENERIC_FOLDERS =
  /^(music|audio|sdcard|emulated|0|1|download|downloads|songs|tracks|whatsapp|telegram|recordings|dcim|internal|external|storage)$/i;

const albumFromUri = (uri?: string | null): string | undefined => {
  // content:// URIs have no real folder name (it would show as "media")
  if (!uri || uri.startsWith("content:")) return undefined;
  try {
    const clean = uri.split("?")[0].split("#")[0];
    const parts = clean.split("/").filter(Boolean);
    if (parts.length < 2) return undefined;
    const folder = decodeURIComponent(parts[parts.length - 2]).trim();
    if (!folder || GENERIC_FOLDERS.test(folder)) return undefined;
    return folder;
  } catch {
    return undefined;
  }
};

interface AlbumItem {
  key: string;
  name: string;
  artist: string;
  artwork?: string;
  songs: any[];
  /** Latest "date added" among the album's songs (ms, 0 = unknown). */
  addedAt: number;
  /** Release year from tags (0 = unknown). */
  year: number;
}

const shuffleArray = <T,>(arr: T[]): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// â”€â”€ Date helpers (used by Recently Added / Newest / Oldest) â”€â”€â”€â”€â”€â”€â”€â”€
const songAddedAt = (s: any): number => {
  const raw =
    s?.dateAdded ??
    s?.addedAt ??
    s?.creationTime ??
    s?.modificationTime ??
    s?.dateModified ??
    0;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n < 1e11 ? n * 1000 : n; // seconds â†’ ms
};

const parseYear = (v: any): number => {
  const y = parseInt(String(v ?? ""), 10);
  return Number.isFinite(y) && y > 0 ? y : 0;
};

// Release time of an album: tag year if we have it, else date added.
const releaseStamp = (a: AlbumItem): number =>
  a.year > 0 ? Date.UTC(a.year, 0, 1) : a.addedAt;

// â”€â”€ Sorting â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const byName = (a: AlbumItem, b: AlbumItem) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

const COMPARATORS: Record<SortKey, (a: AlbumItem, b: AlbumItem) => number> = {
  title: byName,
  recent: (a, b) => b.addedAt - a.addedAt || byName(a, b),
  artist: (a, b) => {
    const au = a.artist === UNKNOWN_ARTIST;
    const bu = b.artist === UNKNOWN_ARTIST;
    if (au !== bu) return au ? 1 : -1; // various artists.s go last
    return (
      a.artist.localeCompare(b.artist, undefined, { sensitivity: "base" }) ||
      byName(a, b)
    );
  },
  newest: (a, b) => releaseStamp(b) - releaseStamp(a) || byName(a, b),
  // Albums with no date info (0) go last instead of first.
  oldest: (a, b) =>
    (releaseStamp(a) || Infinity) - (releaseStamp(b) || Infinity) ||
    byName(a, b),
};

// â”€â”€ Favourites helper â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Accepts a Set, an array of ids / song objects, or an { [id]: true } map.
const toIdSet = (src: any): Set<string> => {
  const out = new Set<string>();
  if (!src) return out;
  if (src instanceof Set || Array.isArray(src)) {
    src.forEach((x: any) =>
      out.add(String(x && typeof x === "object" ? x.id : x)),
    );
  } else if (typeof src === "object") {
    Object.keys(src).forEach((k) => {
      if (src[k]) out.add(k);
    });
  }
  return out;
};

// â”€â”€ Theme-aware default album artwork â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const DefaultAlbumArt = React.memo(function DefaultAlbumArt({
  size,
  radius = 10,
}: {
  size: number;
  radius?: number;
}) {
  const [failed, setFailed] = React.useState(false);
  const theme = useTheme() as any;

  const isDark = theme.mode === "dark";
  const bgColor = isDark ? "#1c1c1e" : "#bcbcc4";
  const textColor = isDark ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.55)";

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: bgColor,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      {!failed ? (
        <Image
          source={MUSIC_DEFAULT_PNG}
          style={{ width: size, height: size }}
          resizeMode="cover"
          fadeDuration={0}
          onError={() => setFailed(true)}
        />
      ) : (
        <Text
          style={{ color: textColor, fontSize: size * 0.4, fontWeight: "700" }}
        >
          â™ª
        </Text>
      )}
    </View>
  );
});

// â”€â”€ Safe album image â€” falls back to default when URI is broken â”€â”€â”€â”€
const SafeAlbumImage = React.memo(function SafeAlbumImage({
  uri,
  size,
  radius = 10,
}: {
  uri: string;
  size: number;
  radius?: number;
}) {
  const [failed, setFailed] = React.useState(false);

  useEffect(() => {
    setFailed(false);
  }, [uri]);

  if (failed) {
    return <DefaultAlbumArt size={size} radius={radius} />;
  }

  return (
    <Image
      key={uri}
      source={{ uri }}
      style={{ width: size, height: size, borderRadius: radius }}
      resizeMode="cover"
      // Android: decode at display size instead of full-size cover art.
      // This is a big scroll-smoothness win with large embedded artwork.
      resizeMethod="resize"
      fadeDuration={0}
      onError={() => setFailed(true)}
    />
  );
});

// â”€â”€ Album card (memoized: only re-renders when ITS data changes) â”€â”€â”€
interface AlbumCardProps {
  item: AlbumItem;
  width: number;
  isDark: boolean;
  textColor: string;
  subColor: string;
  onOpen: (key: string) => void;
}

const AlbumCard = React.memo(
  function AlbumCard({
    item,
    width,
    isDark,
    textColor,
    subColor,
    onOpen,
  }: AlbumCardProps) {
    const artBorder = isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.10)";

    return (
      <TouchableOpacity
        style={[styles.albumCard, { width }]}
        activeOpacity={0.82}
        onPress={() => onOpen(item.key)}
      >
        <View style={[styles.albumArtWrap, { width, height: width }]}>
          {item.artwork ? (
            <SafeAlbumImage uri={item.artwork} size={width} radius={10} />
          ) : (
            <DefaultAlbumArt size={width} radius={10} />
          )}

          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                borderRadius: 10,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: artBorder,
              },
            ]}
          />
        </View>

        <Text
          numberOfLines={1}
          style={[styles.albumName, { color: textColor }]}
        >
          {item.name}
        </Text>
        <Text
          numberOfLines={1}
          style={[styles.albumArtist, { color: subColor }]}
        >
          {item.artist}
        </Text>
      </TouchableOpacity>
    );
  },
  (a, b) =>
    a.width === b.width &&
    a.isDark === b.isDark &&
    a.textColor === b.textColor &&
    a.subColor === b.subColor &&
    a.onOpen === b.onOpen &&
    a.item.key === b.item.key &&
    a.item.name === b.item.name &&
    a.item.artist === b.item.artist &&
    a.item.artwork === b.item.artwork,
);

const ItemSeparator = React.memo(function ItemSeparator() {
  return <View style={styles.rowSeparator} />;
});

// â”€â”€ Bottom sheet â€” rendered in a Modal so it is ALWAYS the top layer
//    (above header, mini player, tab barâ€¦). Transparent: no dim overlay.
interface BottomSheetProps<T extends string> {
  visible: boolean;
  title: string;
  options: MenuOption<T>[];
  selected: T;
  bottomInset: number;
  theme: any;
  onSelect: (key: T) => void;
  onClose: () => void;
}

function BottomSheet<T extends string>({
  visible,
  title,
  options,
  selected,
  bottomInset,
  theme,
  onSelect,
  onClose,
}: BottomSheetProps<T>) {
  const anim = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(false);
  const [sheetH, setSheetH] = useState(420);

  // Mount first, THEN animate (so the native-driven animation has a view).
  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      Animated.timing(anim, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(anim, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [visible, mounted, anim]);

  if (!mounted) return null;

  return (
    <Modal
      transparent
      visible
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
      {...MODAL_EXTRA}
    >
      {/* Invisible tap-catcher: closes the sheet, adds NO dim/overlay. */}
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

      <Animated.View
        onLayout={(e) => setSheetH(e.nativeEvent.layout.height)}
        style={[
          styles.sheet,
          {
            backgroundColor: theme.surface,
            paddingBottom: Math.max(bottomInset, 16) + 8,
            transform: [
              {
                translateY: anim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [sheetH, 0],
                }),
              },
            ],
          },
        ]}
      >
        <Text style={[styles.sheetTitle, { color: theme.text }]}>{title}</Text>

        {options.map((opt) => {
          const active = opt.key === selected;
          return (
            <TouchableOpacity
              key={opt.key}
              style={styles.sheetItem}
              activeOpacity={0.7}
              onPress={() => onSelect(opt.key)}
            >
              <View style={styles.sheetCheckSlot}>
                {active ? (
                  <View
                    style={[styles.sheetCheck, { borderColor: theme.text }]}
                  />
                ) : null}
              </View>
              <Text
                numberOfLines={1}
                style={[styles.sheetLabel, { color: theme.text }]}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </Animated.View>
    </Modal>
  );
}

// â”€â”€ Sheet host â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Owns the open/closed state, so opening/closing a sheet never
// re-renders the album grid (that was the main cause of the lag).
interface SheetHostHandle {
  toggle: (m: MenuKey) => void;
}

interface SheetHostProps {
  filter: FilterKey;
  sortKey: SortKey;
  onFilterChange: (k: FilterKey) => void;
  onSortChange: (k: SortKey) => void;
  bottomInset: number;
  theme: any;
}

const SheetHost = React.memo(
  React.forwardRef<SheetHostHandle, SheetHostProps>(function SheetHost(
    { filter, sortKey, onFilterChange, onSortChange, bottomInset, theme },
    ref,
  ) {
    const [menu, setMenu] = useState<MenuKey | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        toggle: (m) => setMenu((cur) => (cur === m ? null : m)),
      }),
      [],
    );

    const close = useCallback(() => setMenu(null), []);

    // Close first (instant), apply the change on the next frame so the
    // heavy list update never delays the sheet's slide-down.
    const pickFilter = useCallback(
      (k: FilterKey) => {
        setMenu(null);
        requestAnimationFrame(() => onFilterChange(k));
      },
      [onFilterChange],
    );
    const pickSort = useCallback(
      (k: SortKey) => {
        setMenu(null);
        requestAnimationFrame(() => onSortChange(k));
      },
      [onSortChange],
    );

    return (
      <>
        <BottomSheet
          visible={menu === "filter"}
          title="Filter By"
          options={FILTER_OPTIONS}
          selected={filter}
          bottomInset={bottomInset}
          theme={theme}
          onSelect={pickFilter}
          onClose={close}
        />
        <BottomSheet
          visible={menu === "sort"}
          title="Sort By"
          options={SORT_OPTIONS}
          selected={sortKey}
          bottomInset={bottomInset}
          theme={theme}
          onSelect={pickSort}
          onClose={close}
        />
      </>
    );
  }),
);
const findCatalog = (id: any) => {
  const sid = String(id);
  for (const a of REMOTE_ALBUMS) {
    const s: any = a.songs.find(
      (r: any) => String(r.id) === sid || String(r.numericId) === sid,
    );
    if (s) return { album: a as any, song: s };
  }
  return undefined;
};
const isRemoteSong = (s: any): boolean =>
  /^https?:\/\//i.test(String(s?.uri ?? s?.url ?? s?.path ?? "")) ||
  !!findCatalog(s?.id);
const isLocalUri = (uri: any): boolean =>
  /^(file:|content:|\/)/i.test(String(uri ?? ""));

export default function AlbumScreen() {
  const theme = useTheme();
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();

  const BG_COLOR = theme.background;
  const SURFACE_COLOR = theme.surface;
  const ACCENT = theme.iconsColour;
  const isDark = theme.mode === "dark";
  const CONTROL_BG = isDark ? "#1c1c1e" : SURFACE_COLOR;

  const { width: winW } = useWindowDimensions();
  const CARD_W = (winW - H_PAD * 2 - GAP) / 2;

  const songs = useMediaStore((s) => s.songs ?? EMPTY_SONGS);
  // âš ï¸ Favourites: reads the first of these fields that exists in your
  // media store. Rename to match your store if yours is different.
  const favSource = useMediaStore(
    (s: any) =>
      s.favorites ??
      s.favourites ??
      s.favoriteIds ??
      s.favouriteIds ??
      s.likedSongs ??
      EMPTY_FAVS,
  );
  const { scanAll } = useMediaScanner();
  const { loadAndPlay } = useAudioPlayer();
  const { artworkMap } = useArtworkCache(songs);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [sortKey, setSortKey] = useState<SortKey>("title");
  const [refreshing, setRefreshing] = useState(false);
  const [scanning, setScanning] = useState(() => songs.length === 0);
  const refreshBusy = useRef(false);
  const initialScanStarted = useRef(false);
  const mounted = useRef(true);
  const sheetRef = useRef<SheetHostHandle>(null);
  const albumByKey = useRef<Map<string, AlbumItem>>(new Map());

  const favSet = useMemo(() => toIdSet(favSource), [favSource]);
  const isFavourite = useCallback(
    (song: any) =>
      song?.isFavorite === true ||
      song?.favorite === true ||
      song?.liked === true ||
      favSet.has(String(song?.id)),
    [favSet],
  );

  // Header icons just poke the sheet host â€” no screen re-render.
  const headerActions = useMemo(
    () => [
      // List icon â†’ "Filter By" sheet
      {
        key: "filter",
        icon: LIST_ICON,
        iconStyle: { width: 23, height: 20 },
        onPress: () => sheetRef.current?.toggle("filter"),
      },
      // More icon (far right) â†’ "Sort By" sheet
      {
        key: "more",
        icon: MORE_ICON,
        iconStyle: { width: 22, height: 22 },
        onPress: () => sheetRef.current?.toggle("sort"),
      },
    ],
    [],
  );

  // âœ… Boot minimum â€” forced visible time on mount.
  const [bootMinDone, setBootMinDone] = useState(false);
  useEffect(() => {
    if (MIN_BOOT_LOADER_MS <= 0) {
      setBootMinDone(true);
      return;
    }
    const t = setTimeout(() => setBootMinDone(true), MIN_BOOT_LOADER_MS);
    return () => clearTimeout(t);
  }, []);

  // Seed tagData + tagsReady synchronously from the cache
  const [tagData, setTagData] = useState<Record<string, AudioTags>>(() => {
    const init: Record<string, AudioTags> = {};
    songs.forEach((s: any) => {
      if (hasCachedTags(s.id)) init[s.id] = getCachedTags(s.id) ?? {};
    });
    return init;
  });

  const [tagsReady, setTagsReady] = useState(
    () => songs.length === 0 || songs.every((s: any) => hasCachedTags(s.id)),
  );
  const requestedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // â”€â”€ Initial scan â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  useEffect(() => {
    if (initialScanStarted.current) return;
    initialScanStarted.current = true;
    if (songs.length > 0) {
      setScanning(false);
      return;
    }
    setScanning(true);
    scanAll()
      .catch(console.error)
      .finally(() => {
        if (mounted.current) setScanning(false);
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (songs.length > 0) setScanning(false);
  }, [songs.length]);

  // â”€â”€ Read ID3 tags in parallel â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  useEffect(() => {
    if (songs.length === 0) return;

    const initial: Record<string, AudioTags> = {};
    const missing: any[] = [];

    songs.forEach((s: any) => {
      if (hasCachedTags(s.id)) {
        initial[s.id] = getCachedTags(s.id) ?? {};
      } else if (!requestedRef.current.has(s.id)) {
        missing.push(s);
      }
    });

    if (Object.keys(initial).length > 0) {
      setTagData((prev) => ({ ...prev, ...initial }));
    }

    if (missing.length === 0) {
      setTagsReady(true);
      return;
    }

    missing.forEach((s) => requestedRef.current.add(s.id));

    (async () => {
      let batch: Record<string, AudioTags> = {};
      let cursor = 0;
      let lastFlush = Date.now();

      const flush = () => {
        lastFlush = Date.now();
        if (Object.keys(batch).length > 0 && mounted.current) {
          const toSave = batch;
          setTagData((prev) => ({ ...prev, ...toSave }));
          batch = {};
        }
      };

      const worker = async () => {
        while (cursor < missing.length && mounted.current) {
          const s = missing[cursor++];
          const uri = (s as any).uri ?? (s as any).path;
          try {
            batch[s.id] = uri ? await readAndCacheTags(s.id, uri) : {};
          } catch {
            batch[s.id] = {};
          }
          // âœ… Time-based flush: regrouping all albums on every 10 songs
          //    was freezing the UI while tags were loading.
          if (Date.now() - lastFlush > TAG_FLUSH_MS) flush();
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(TAG_CONCURRENCY, missing.length) }, () =>
          worker(),
        ),
      );
      flush();

      if (mounted.current) setTagsReady(true);
    })();
  }, [songs]);

  // Safety timeout
  useEffect(() => {
    if (tagsReady) return;
    if (songs.length === 0) return;

    if (songs.every((s: any) => hasCachedTags(s.id))) {
      setTagsReady(true);
      return;
    }

    const t = setTimeout(() => {
      if (mounted.current) setTagsReady(true);
    }, TAG_WAIT_MS);

    return () => clearTimeout(t);
  }, [songs.length, tagsReady]);

  // â”€â”€ Group songs â†’ albums (unsorted; sorting happens below) â”€â”€â”€â”€â”€â”€â”€â”€
  const albums = useMemo<AlbumItem[]>(() => {
    const map = new Map<string, AlbumItem>();

    songs.forEach((song: any) => {
      const tagged = tagData[song.id];
      const cached = getCachedTags(song.id);
      const uri = song.uri ?? song.path;

      const rawAlbum =
        (tagged?.album && tagged.album.trim()) ||
        (cached?.album && cached.album.trim()) ||
        (typeof song.album === "string" && song.album.trim()) ||
        albumFromUri(song.path ?? uri);
      const catalog = isLocalUri(uri) ? undefined : findCatalog(song.id);

      const artist = resolveArtistName({
        taggedAlbumArtist: (tagged as any)?.albumArtist,
        catalogAlbumArtist: catalog?.album?.artist,
        taggedArtist: (tagged as any)?.artist ?? song?.artist,
      });

      const name = cleanName(rawAlbum, UNKNOWN_ALBUM);
      const key = name.toLowerCase();

      const art =
        song.artwork ?? song.artworkUri ?? song.cover ?? artworkMap[song.id];

      const added = songAddedAt(song);
      const year = parseYear(
        (tagged as any)?.year ?? (cached as any)?.year ?? song.year,
      );

      if (!map.has(key)) {
        map.set(key, {
          key,
          name,
          artist: artist || UNKNOWN_ARTIST,
          artwork: art,
          songs: [],
          addedAt: 0,
          year: 0,
        });
      }
      const entry = map.get(key)!;
      entry.songs.push(song);
      if (!entry.artwork && art) entry.artwork = art;
      if (entry.artist === UNKNOWN_ARTIST && artist) {
        entry.artist = artist;
      }
      if (added > entry.addedAt) entry.addedAt = added;
      if (!entry.year && year) entry.year = year;
    });

    albumByKey.current = map;
    return Array.from(map.values());
  }, [songs, artworkMap, tagData]);

  // â”€â”€ Filter (Filter By) â†’ search â†’ sort (Sort By) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const filteredAlbums = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = albums;

    if (filter === "favourites") {
      list = list.filter((a) => a.songs.some(isFavourite));
    }
    if (q) {
      list = list.filter((a) =>
        `${a.name} ${a.artist}`.toLowerCase().includes(q),
      );
    }
    return [...list].sort(COMPARATORS[sortKey]);
  }, [albums, search, filter, sortKey, isFavourite]);

  const allSongsInView = useMemo(() => {
    const all = filteredAlbums.flatMap((a) => a.songs);
    // In the Favourites view, Play / Shuffle only use favourite songs.
    return filter === "favourites" ? all.filter(isFavourite) : all;
  }, [filteredAlbums, filter, isFavourite]);

  const playAll = useCallback(
    async (shuffle: boolean) => {
      if (allSongsInView.length === 0) {
        showToast("No albums to play");
        return;
      }
      const queue = shuffle ? shuffleArray(allSongsInView) : allSongsInView;
      try {
        await loadAndPlay(queue, 0);
      } catch {
        showToast("Playback failed");
      }
    },
    [allSongsInView, loadAndPlay],
  );

  const onRefresh = useCallback(async () => {
    if (refreshBusy.current) return;
    refreshBusy.current = true;
    setRefreshing(true);
    try {
      await scanAll();
      showToast("Library refreshed");
    } catch {
      showToast("Unable to scan");
    } finally {
      refreshBusy.current = false;
      if (mounted.current) setRefreshing(false);
    }
  }, [scanAll]);

  const openAlbum = useCallback(
    (key: string) => {
      const item = albumByKey.current.get(key);
      if (!item) return;
      nav.navigate("AlbumDetails", {
        albumName: item.name,
        songIds: item.songs.map((s: any) => s.id),
        // âœ… pass the currently resolved art so the details
        //    screen paints instantly instead of flashing default
        artwork: item.artwork,
      });
    },
    [nav],
  );

  // â”€â”€ Row item (stable identity â†’ FlatList doesn't redo every cell) â”€â”€
  const renderAlbum = useCallback(
    ({ item }: { item: AlbumItem }) => (
      <AlbumCard
        item={item}
        width={CARD_W}
        isDark={isDark}
        textColor={theme.text}
        subColor={theme.textSecondary}
        onOpen={openAlbum}
      />
    ),
    [CARD_W, isDark, theme.text, theme.textSecondary, openAlbum],
  );

  const listHeader = useMemo(
    () => (
      <View style={styles.headerSection}>
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: CONTROL_BG }]}
            activeOpacity={0.75}
            onPress={() => playAll(false)}
          >
            <PlayIcon size={20} color={ACCENT} />
            <Text style={[styles.actionLabel, { color: ACCENT }]}>Play</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: CONTROL_BG }]}
            activeOpacity={0.75}
            onPress={() => playAll(true)}
          >
            <ShuffleIcon size={20} color={ACCENT} />
            <Text style={[styles.actionLabel, { color: ACCENT }]}>Shuffle</Text>
          </TouchableOpacity>
        </View>
      </View>
    ),
    [CONTROL_BG, ACCENT, playAll],
  );

  const showLoading =
    !bootMinDone || scanning || (songs.length > 0 && !tagsReady);

  const searching = search.trim().length > 0;
  const noFavourites =
    albums.length > 0 && filter === "favourites" && !searching;
  const emptyTitle =
    albums.length === 0
      ? "No albums found"
      : noFavourites
        ? "No favourite albums"
        : "No matching albums";
  const emptyText =
    albums.length === 0
      ? "Pull down to scan your device again."
      : noFavourites
        ? "Mark songs as favourite to see their albums here."
        : "Try another album or artist name.";

  const emptyEl = useMemo(
    () => (
      <View style={styles.empty}>
        <Text style={[styles.emptyTitle, { color: theme.text }]}>
          {emptyTitle}
        </Text>
        <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
          {emptyText}
        </Text>
      </View>
    ),
    [emptyTitle, emptyText, theme.text, theme.textSecondary],
  );

  const refreshControl = useMemo(
    () => (
      <RefreshControl
        refreshing={refreshing}
        onRefresh={onRefresh}
        tintColor={ACCENT}
        colors={[ACCENT]}
        progressBackgroundColor={SURFACE_COLOR}
        progressViewOffset={Platform.OS === "android" ? 8 : 0}
      />
    ),
    [refreshing, onRefresh, ACCENT, SURFACE_COLOR],
  );

  return (
    <View style={[styles.container, { backgroundColor: BG_COLOR }]}>
      <LibraryPageHeaders
        colors={theme}
        topInset={insets.top}
        title="Albums"
        onBack={() => nav.goBack()}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search albums, artists"
        actions={headerActions}
      />

      <View
        style={[styles.listWrap, { opacity: showLoading ? 0 : 1 }]}
        pointerEvents={showLoading ? "none" : "auto"}
      >
        <FlatList
          key="albums-grid"
          data={filteredAlbums}
          numColumns={2}
          keyExtractor={(it) => it.key}
          ListHeaderComponent={listHeader}
          renderItem={renderAlbum}
          columnWrapperStyle={styles.columnWrap}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={ItemSeparator}
          initialNumToRender={8}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews={Platform.OS === "android"}
          refreshControl={refreshControl}
          ListEmptyComponent={emptyEl}
        />
      </View>

      <ScreenLoader visible={showLoading} />

      {/* Filter By + Sort By sheets (Modal â†’ always on top) */}
      <SheetHost
        ref={sheetRef}
        filter={filter}
        sortKey={sortKey}
        onFilterChange={setFilter}
        onSortChange={setSortKey}
        bottomInset={insets.bottom}
        theme={theme}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  listWrap: { flex: 1 },
  listContent: { paddingBottom: 150, flexGrow: 1 },
  columnWrap: {
    paddingHorizontal: H_PAD,
    justifyContent: "space-between",
  },
  rowSeparator: { height: 18 },
  headerSection: { paddingHorizontal: 12, paddingTop: 0 },
  // Same gap as Albums title â†’ search input.
  actionRow: { flexDirection: "row", marginTop: SECTION_GAP, marginBottom: 16 },
  actionBtn: {
    flex: 1,
    height: ACTION_HEIGHT,
    borderRadius: ACTION_RADIUS,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 6,
  },
  actionLabel: {
    marginLeft: 8,
    fontSize: 17,
    fontWeight: "600",
    fontFamily: FONT,
  },
  albumCard: { alignItems: "flex-start" },
  albumArtWrap: {
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "#1c1c1e",
  },
  albumName: {
    marginTop: 8,
    fontSize: 15,
    fontWeight: "700",
    fontFamily: FONT,
    width: "100%",
  },
  albumArtist: {
    marginTop: 2,
    fontSize: 12.5,
    fontFamily: FONT,
    width: "100%",
  },
  empty: {
    flex: 1,
    minHeight: 300,
    paddingHorizontal: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    fontFamily: FONT,
    textAlign: "center",
  },
  emptyText: {
    marginTop: 8,
    fontSize: 13,
    fontFamily: FONT,
    textAlign: "center",
  },

  // â”€â”€ Bottom sheet â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    paddingTop: 18,
    elevation: 24,
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -4 },
  },
  sheetTitle: {
    textAlign: "center",
    fontSize: 19,
    fontWeight: "700",
    fontFamily: FONT,
    paddingBottom: 12,
  },
  sheetItem: {
    height: SHEET_ROW_HEIGHT,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
  },
  sheetCheckSlot: {
    width: 24,
    height: 24,
    marginRight: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  // Drawn check mark (no font/icon dependency)
  sheetCheck: {
    width: 10,
    height: 18,
    marginTop: -4,
    borderRightWidth: 2.5,
    borderBottomWidth: 2.5,
    transform: [{ rotate: "45deg" }],
  },
  sheetLabel: {
    flex: 1,
    fontSize: 18,
    fontWeight: "400",
    fontFamily: FONT,
  },
});