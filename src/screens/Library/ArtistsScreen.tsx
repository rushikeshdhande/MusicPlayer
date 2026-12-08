import { uniqueById } from "../../utils/uniqueById";
// src/screens/ArtistsScreen.tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Modal,
  Pressable,
  FlatList,
  Animated,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import Svg, { Path } from "react-native-svg";
import { useArtworkCache } from "../../hooks/useArtworkCache";
import { useTheme } from "../../hooks/useTheme";
import { useSettingsStore } from "../../store/settingsStore";
import { ALL_SONGS as REMOTE_ALL_SONGS } from "../../services/api/remoteAlbums";
import { useMediaStore } from "../../store/mediaStore";
import { useArtistStore } from "../../store/artistStore";
import { useId3Tags } from "../../hooks/useId3Tags";
import { resolveArtistName, UNKNOWN_ARTIST } from "../../utils/cleanArtistName";
import { REMOTE_ALBUMS } from "../../services/api/remoteAlbums";

// ✅ shared header (top bar + title + search)
import LibraryPageHeaders from "../../components/layout/LibraryPageHeaders";

const LIST_ICON = require("../../../assets/images/list.webp");
const FONT = "sans-serif";

const StarFillIcon = ({
  color = "#f92c47",
  size = 14,
}: {
  color?: string;
  size?: number;
}) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
      fill={color}
    />
  </Svg>
);

const ArtistPlaceholder = ({
  color = "#f92c47",
  size = 24,
}: {
  color?: string;
  size?: number;
}) => (
  <Svg width={size} height={size} viewBox="3.5 4 17 16" fill="none">
    <Path
      fill={color}
      d="M18.39 9.42c1.289-1.282 1.34-2.908.102-4.139-1.23-1.216-2.85-1.186-4.138.103zm-6.08 9.858a.66.66 0 0 0 .667-.667v-4.328l-.051-1.048 2.234-2.072c.842.11 1.728-.235 2.49-1.004l-4.03-4.035c-.776.761-1.098 1.633-.988 2.475l-6.805 7.332c-.278.3-.322.717.022 1.062L4.913 18.2a.31.31 0 0 0 .037.418l.212.22a.31.31 0 0 0 .425.029l1.208-.945c.33.344.755.3 1.048.022l3.8-3.516v4.182a.66.66 0 0 0 .667.667zm-5.053-2.073-.674-.674 6.453-6.84q.186.307.461.593.274.276.571.476z"
    />
  </Svg>
);

type ArtistGroup = { name: string; songs: any[] };

const isUnknownArtist = (a?: string | null): boolean => {
  if (!a) return true;
  return /^<?\s*unknown(\s+artist)?\s*>?$/i.test(a.trim());
};

export default function ArtistsScreen() {
  const nav = useNavigation<any>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const localSongs = useMediaStore((s: any) => s.songs ?? []);
  const localSongsEnabled = useSettingsStore((s) => s.localSongsEnabled);
  const remoteSongsEnabled = useSettingsStore((s) => s.remoteSongsEnabled);

  const songs = useMemo(() => {
    const locals = localSongsEnabled ? localSongs : [];
    const remotes = remoteSongsEnabled ? REMOTE_ALL_SONGS : [];
    return uniqueById<any>([...locals, ...remotes]);
  }, [localSongs, localSongsEnabled, remoteSongsEnabled]);
  const { tagData } = useId3Tags(songs);
  const { artworkMap } = useArtworkCache(songs);
  const favourites = useArtistStore((s) => s.favourites);
  const hydrate = useArtistStore((s) => s.hydrate);
  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "favourites">("all");
  const [menuVisible, setMenuVisible] = useState(false);

  // ── Bottom Sheet Animation Values ──
  const translateYAnim = useRef(new Animated.Value(300)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (menuVisible) {
      Animated.parallel([
        Animated.spring(translateYAnim, {
          toValue: 0,
          tension: 65,
          friction: 10,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(translateYAnim, {
          toValue: 300,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [menuVisible, translateYAnim, opacityAnim]);

  const openMenu = () => setMenuVisible(true);
  const closeMenu = () => {
    Animated.parallel([
      Animated.timing(translateYAnim, {
        toValue: 300,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => setMenuVisible(false));
  };

  // ── Merge local songs and remote albums into artist groups ──
  const artistGroups = useMemo<ArtistGroup[]>(() => {
    const map = new Map<string, ArtistGroup>();

    const addArtist = (rawName: string, songData?: any) => {
      if (!rawName) return;

      const name = rawName.trim().replace(/\s+/g, " ");
      if (!name || isUnknownArtist(name)) return;

      const key = name.toLowerCase();

      let g = map.get(key);

      if (!g) {
        g = { name, songs: [] };
        map.set(key, g);
      }

      if (songData) {
        const songId = String(songData.id ?? "");
        const numericId = String(songData.numericId ?? "");

        const alreadyExists = g.songs.some((s: any) => {
          return (
            (songId && String(s.id ?? "") === songId) ||
            (numericId && String(s.numericId ?? "") === numericId)
          );
        });

        if (!alreadyExists) {
          g.songs.push(songData);
        }
      }
    };

    // 1. Process local songs
    songs.forEach((s: any) => {
      const name = resolveArtistName(s.artist, tagData[s.id]?.artist);
      if (name !== UNKNOWN_ARTIST) {
        addArtist(name, s);
      }
    });

    // Only Album Artist
    // Only Album Artist — skip entirely when Remote is off
    if (remoteSongsEnabled) {
      REMOTE_ALBUMS.forEach((album) => {
        const albumArtist = album.artist?.trim();

        if (!albumArtist || isUnknownArtist(albumArtist)) return;

        album.songs.forEach((song) => {
          addArtist(albumArtist, song);
        });
      });
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    );
  }, [songs, tagData]);

  const filtered = useMemo(() => {
    let list = artistGroups;
    if (filterMode === "favourites")
      list = list.filter((g) => !!favourites[g.name]);
    const q = search.trim().toLowerCase();
    if (q) list = list.filter((g) => g.name.toLowerCase().includes(q));
    return list;
  }, [artistGroups, filterMode, search, favourites]);

  const renderArtist = ({ item }: { item: ArtistGroup }) => {
    const isFav = !!favourites[item.name];
    const artistArt = item.songs
      .map((song: any) => {
        const id = song.id || song._id;

        return (
          song.artwork ||
          song.artworkUri ||
          song.cover ||
          artworkMap[id]
        );
      })
      .find(Boolean);
    return (
      <TouchableOpacity
        style={styles.row}
        activeOpacity={0.7}
        onPress={() => nav.navigate("ArtistDetails", { artistName: item.name })}
      >
        <View style={[styles.artWrap, { backgroundColor: theme.surface }]}>
          {artistArt ? (
            <Image
              source={{ uri: artistArt }}
              style={styles.artistImage}
              resizeMode="cover"
              fadeDuration={0}
            />
          ) : (
            <ArtistPlaceholder color={theme.iconsColour} size={30} />
          )}
        </View>
        <View style={styles.info}>
          <Text numberOfLines={1} style={[styles.name, { color: theme.text }]}>
            {item.name}
          </Text>

        </View>
        {isFav && <StarFillIcon color={theme.iconsColour} size={14} />}
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* ---------- SHARED HEADER (top bar + title + search) ---------- */}
      <LibraryPageHeaders
        colors={theme}
        topInset={insets.top}
        title="Artists"
        onBack={() => nav.goBack()}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search in Artists"
        actions={[
          {
            key: "menu",
            icon: LIST_ICON,
            iconStyle: { width: 23, height: 20 },
            onPress: openMenu,
          },
        ]}
      />

      {/* ---------- LIST ---------- */}
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.name}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 100 }}
        renderItem={renderArtist}
        ItemSeparatorComponent={() => (
          <View
            style={{
              height: StyleSheet.hairlineWidth,
              backgroundColor: "#ffffff3c",
              marginLeft: 80,
              marginRight: 8,
            }}
          />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {filterMode === "favourites"
                ? "No favourite artists"
                : "No artists found"}
            </Text>
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
              {filterMode === "favourites"
                ? "Tap the star on an artist to add them here."
                : "Scan your library to find artists."}
            </Text>
          </View>
        }
      />

      {/* ---------- BOTTOM SHEET POPUP (No Overlay, Centered Text) ---------- */}
      <Modal
        visible={menuVisible}
        transparent
        animationType="none"
        onRequestClose={closeMenu}
        statusBarTranslucent
      >
        <View style={styles.modalRoot}>
          {/* Invisible full-screen backdrop to catch outside taps */}
          <Pressable style={StyleSheet.absoluteFill} onPress={closeMenu} />

          {/* Animated Bottom Sheet */}
          <Animated.View
            style={[
              styles.popupCard,
              {
                backgroundColor: theme.surface,
                paddingBottom: insets.bottom + 12,
                borderTopColor: theme.border,
                opacity: opacityAnim,
                transform: [{ translateY: translateYAnim }],
              },
            ]}
          >
            <View
              style={[styles.popupHandle, { backgroundColor: theme.border }]}
            />

            <Text style={[styles.popupTitle, { color: theme.textSecondary }]}>
              Filter By
            </Text>

            <View
              style={[styles.popupDivider, { backgroundColor: theme.border }]}
            />

            <TouchableOpacity
              style={styles.popupRow}
              onPress={() => {
                setFilterMode("all");
                closeMenu();
              }}
            >
              <View style={styles.popupRowInner}>
                <Text
                  style={[
                    styles.popupOptionText,
                    {
                      color:
                        filterMode === "all"
                          ? theme.iconsColour
                          : theme.text,
                    },
                  ]}
                >
                  All Artist
                </Text>
                {filterMode === "all" && (
                  <Text
                    style={[
                      styles.popupCheck,
                      { color: theme.iconsColour },
                    ]}
                  >
                    ✓
                  </Text>
                )}
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.popupRow}
              onPress={() => {
                setFilterMode("favourites");
                closeMenu();
              }}
            >
              <View style={styles.popupRowInner}>
                <Text
                  style={[
                    styles.popupOptionText,
                    {
                      color:
                        filterMode === "favourites"
                          ? theme.iconsColour
                          : theme.text,
                    },
                  ]}
                >
                  Favourites
                </Text>
                {filterMode === "favourites" && (
                  <Text
                    style={[
                      styles.popupCheck,
                      { color: theme.iconsColour },
                    ]}
                  >
                    ✓
                  </Text>
                )}
              </View>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </Modal>
    </View>
  );
}

// ============================================================
// Styles
// ============================================================
const styles = StyleSheet.create({
  container: { flex: 1 },

  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  artWrap: {
    width: 48,
    height: 48,
    borderRadius: 28,
    overflow: "hidden",
    marginRight: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  info: { flex: 1, minWidth: 0 },
  name: { fontSize: 16.5, fontWeight: "600", fontFamily: FONT },

  empty: { paddingHorizontal: 24, paddingTop: 60, alignItems: "center" },
  emptyTitle: { fontSize: 18, fontWeight: "700", fontFamily: FONT },
  emptyText: {
    fontSize: 13,
    marginTop: 8,
    textAlign: "center",
    fontFamily: FONT,
  },

  // ── Bottom Sheet Popup Styles ──
  modalRoot: {
    flex: 1,
    justifyContent: "flex-end",
  },
  popupCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingTop: 12,
    width: "100%",
    alignItems: "center", // Center horizontally
  },
  popupHandle: {
    width: 42,
    height: 5,
    borderRadius: 4,
    alignSelf: "center",
    marginBottom: 16,
  },
  popupTitle: {
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginBottom: 12,
    textAlign: "center",
    fontFamily: FONT,
  },
  popupDivider: {
    height: StyleSheet.hairlineWidth,
    width: "100%",
    marginBottom: 4,
  },
  popupRow: {
    width: "100%",
    paddingVertical: 16,
    alignItems: "center",
  },
  popupRowInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  artistImage: {
    width: "100%",
    height: "100%",
    borderRadius: 28,
  },
  popupOptionText: {
    fontSize: 16,
    fontWeight: "500",
    fontFamily: FONT,
  },
  popupCheck: {
    fontSize: 16,
    marginLeft: 8,
  },
});