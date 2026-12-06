import React, { useMemo, useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  StatusBar,
  Animated,
  Easing,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import Svg, { Path, Defs, RadialGradient, Stop, Rect, Circle, Line } from "react-native-svg";

// Stores & Hooks
import { usePlayHistoryStore } from "../../../core/stores/playHistoryStore";
import { useMediaStore } from "../../../core/stores/mediaStore";
import { useAudioPlayer } from "../../../core/hooks/useAudioPlayer";
import { useArtworkCache } from "../../../core/hooks/useArtworkCache";

import {
  getCachedTags,
  getCachedArtwork,
  readAndCacheTags,
  hasCachedTags,
} from "../../../core/services/audioTags/tagService";

const FONT = "sans-serif";
const MUSIC_DEFAULT_PNG = require("../../../../assets/images/musicdefault.png");

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sept", "Oct", "Nov", "Dec",
];
const FULL_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// â”€â”€ TOP SONGS GRID CONFIG â”€â”€
const TOP_SONGS_LIMIT = 20;     // total songs shown (20 = 5 columns x 4 rows)
const ROWS_PER_COLUMN = 4;      // songs per column
const SIDE_PAD = 20;            // left padding before the first column
const COLUMN_GAP = 20;          // gap between columns
const NEXT_COLUMN_PEEK = 40;    // how much of the next column peeks in on the right
const ROW_HEIGHT = 62;
const ART_SIZE = 52;

// â”€â”€ BACKGROUND FADE-ON-SCROLL CONFIG â”€â”€
const BG_FADE_DISTANCE = 320;   // scroll distance (px) until the gradient reaches its minimum opacity
const BG_MIN_OPACITY = 0.15;    // gradient opacity after scrolling (0 = invisible, 1 = full)
const BG_HEIGHT_RATIO = 0.55;   // gradient height as a fraction of screen height (smaller = shorter)

const BackIcon = ({ color = "#fff" }) => (
  <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
    <Path
      d="M19 12H5M12 19l-7-7 7-7"
      stroke={color}
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const ChevronDown = ({ color = "#fff" }) => (
  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
    <Path
      d="M6 9l6 6 6-6"
      stroke={color}
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const ChevronRight = ({ color = "#fff" }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Path
      d="M9 5l7 7-7 7"
      stroke={color}
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const MoreVerticalIcon = ({ color = "#fff" }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill={color}>
    <Circle cx="12" cy="5" r="2" />
    <Circle cx="12" cy="12" r="2" />
    <Circle cx="12" cy="19" r="2" />
  </Svg>
);

const ShareIcon = ({ color = "#fff" }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Circle cx="18" cy="5" r="3" stroke={color} strokeWidth={2} />
    <Circle cx="6" cy="12" r="3" stroke={color} strokeWidth={2} />
    <Circle cx="18" cy="19" r="3" stroke={color} strokeWidth={2} />
    <Line x1="8.59" y1="13.51" x2="15.42" y2="17.49" stroke={color} strokeWidth={2} />
    <Line x1="15.41" y1="6.51" x2="8.59" y2="10.49" stroke={color} strokeWidth={2} />
  </Svg>
);

export default function ReplayScreen() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const { loadAndPlay } = useAudioPlayer();

  const songs = useMediaStore((s: any) => s.songs);
  const playCounts = usePlayHistoryStore((s: any) => s.counts);

  const { artworkMap } = useArtworkCache(songs);

  const now = new Date();
  const currentMonthIdx = now.getMonth();
  const currentYear = now.getFullYear();

  // Defaults to CURRENT month
  const [selectedMonthIdx, setSelectedMonthIdx] = useState(currentMonthIdx);

  const isSelectedMonthCurrent = selectedMonthIdx === currentMonthIdx;
  const selectedMonthName = FULL_MONTHS[selectedMonthIdx];

  const [tagVersion, setTagVersion] = useState(0);

  const monthScrollRef = useRef<ScrollView>(null);
  useEffect(() => {
    setTimeout(() => {
      monthScrollRef.current?.scrollToEnd({ animated: true });
    }, 200);
  }, []);

  // â”€â”€ TOP SONGS COLUMN SIZING â”€â”€
  // One column = 4 songs. The next column peeks in on the right side.
  const columnWidth = screenWidth - SIDE_PAD - COLUMN_GAP - NEXT_COLUMN_PEEK;
  const snapInterval = columnWidth + COLUMN_GAP;

  // â”€â”€ SMOOTH ANIMATED GRADIENT BACKGROUND â”€â”€
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const drift = useRef(new Animated.Value(0)).current;

  // Vertical scroll position (drives the gradient fade while scrolling)
  const scrollY = useRef(new Animated.Value(0)).current;

  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
        useNativeDriver: true,
      }),
    [scrollY]
  );

  // Gradient opacity = mount fade-in  x  scroll fade-out (smooth, clamped)
  const bgOpacity = useMemo(() => {
    const scrollOpacity = scrollY.interpolate({
      inputRange: [0, BG_FADE_DISTANCE],
      outputRange: [1, BG_MIN_OPACITY],
      extrapolate: "clamp",
    });
    return Animated.multiply(fadeAnim, scrollOpacity);
  }, [fadeAnim, scrollY]);

  // Background fade-in ONLY on mount (no animation on month change)
  useEffect(() => {
    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  // Infinite back-and-forth smooth breathing animation
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 1,
          duration: 8000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: 8000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [drift]);

  const translateX = drift.interpolate({ inputRange: [0, 1], outputRange: [-20, 20] });
  const translateY = drift.interpolate({ inputRange: [0, 1], outputRange: [15, -15] });
  const scale = drift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] });

  // Extract Text Tags if missing
  useEffect(() => {
    let cancelled = false;

    const extractMissingTags = async () => {
      const missing = songs.filter((s: any) => {
        const count = playCounts[s.id] || 0;
        return count > 0 && !hasCachedTags(s.id) && (s.uri || s.path);
      });

      if (missing.length === 0) return;

      for (const song of missing) {
        if (cancelled) return;
        try {
          await readAndCacheTags(song.id, song.uri || song.path);
        } catch (e) {
          console.log("[Replay] Tag extraction failed for", song.id);
        }
      }

      if (!cancelled) {
        setTagVersion((v) => v + 1);
      }
    };

    extractMissingTags();

    return () => {
      cancelled = true;
    };
  }, [songs, playCounts]);

  // Calculate realtime data based on the selected month
  const monthData = useMemo(() => {
    let totalMinutes = 0;
    const songList: any[] = [];

    const isPlayedInSelectedMonth = (timestamp: number | string | undefined) => {
      if (!timestamp) return false;
      const d = new Date(timestamp);
      return (
        d.getMonth() === selectedMonthIdx && d.getFullYear() === currentYear
      );
    };

    songs.forEach((song: any) => {
      const count = playCounts[song.id] || 0;

      const lastPlayedTs =
        song.lastPlayedAt ||
        song.dateAdded ||
        song.createdAt ||
        song.modificationTime ||
        song.timestamp;

      if (count > 0 && isPlayedInSelectedMonth(lastPlayedTs)) {
        const durationMins = (song.duration || 180) / 60;
        const mins = Math.round(count * durationMins);
        totalMinutes += mins;

        const cachedTags = getCachedTags(song.id);
        const rawTitle =
          cachedTags?.title || song.title || song.filename || "Unknown Song";
        const cleanTitle = rawTitle.replace(/\.[^/.]+$/, "");
        const rawArtist =
          cachedTags?.artist ||
          song.artist ||
          song.artistName ||
          song.albumArtist ||
          "various artists.";

        const artFromHook = artworkMap[song.id];
        const artFromCache = getCachedArtwork(song.id);
        const artFromSong = song.artwork || song.artworkUri || song.cover;

        let finalArtUri = artFromHook || artFromCache || artFromSong;

        if (
          typeof finalArtUri === "string" &&
          !finalArtUri.startsWith("http") &&
          !finalArtUri.startsWith("file://") &&
          !finalArtUri.startsWith("content://") &&
          !finalArtUri.startsWith("data:")
        ) {
          finalArtUri = `file://${finalArtUri}`;
        }

        const safeArt = finalArtUri || MUSIC_DEFAULT_PNG;

        songList.push({
          ...song,
          title: cleanTitle,
          artistName: rawArtist,
          safeArt,
          plays: count,
          mins,
        });
      }
    });

    const topSongs = songList
      .sort((a, b) => b.plays - a.plays)
      .slice(0, TOP_SONGS_LIMIT);

    return { totalMinutes, topSongs };
  }, [
    songs,
    playCounts,
    tagVersion,
    artworkMap,
    selectedMonthIdx,
    currentYear,
  ]);

  // Split top songs into columns of 4 â†’ [[1,2,3,4],[5,6,7,8],...]
  const songColumns = useMemo(() => {
    const cols: any[][] = [];
    for (let i = 0; i < monthData.topSongs.length; i += ROWS_PER_COLUMN) {
      cols.push(monthData.topSongs.slice(i, i + ROWS_PER_COLUMN));
    }
    return cols;
  }, [monthData.topSongs]);

  const [displayMins, setDisplayMins] = useState(0);
  useEffect(() => {
    setDisplayMins(0);
    let start = 0;
    const end = monthData.totalMinutes;
    if (start === end) {
      setDisplayMins(end);
      return;
    }

    const stepTime = Math.abs(Math.floor(1500 / (end - start || 1)));
    const timer = setInterval(
      () => {
        start += Math.ceil((end - start) / 10) || 1;
        if (start >= end) {
          setDisplayMins(end);
          clearInterval(timer);
        } else {
          setDisplayMins(start);
        }
      },
      stepTime > 0 ? stepTime : 30,
    );

    return () => clearInterval(timer);
  }, [monthData.totalMinutes]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* â”€â”€ ANIMATED GRADIENT BACKGROUND (fades out smoothly while scrolling) â”€â”€ */}
      <Animated.View
        style={[
          styles.bgWrap,
          {
            height: screenHeight * BG_HEIGHT_RATIO + 100,
            opacity: bgOpacity,
            transform: [{ translateX }, { translateY }, { scale }],
          },
        ]}
        pointerEvents="none"
      >
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id="grad" cx="85%" cy="10%" r="70%" fx="85%" fy="10%">
              <Stop offset="0" stopColor="#FF8C00" stopOpacity="1" />
              <Stop offset="0.3" stopColor="#C81E1E" stopOpacity="0.7" />
              <Stop offset="0.85" stopColor="#000000" stopOpacity="1" />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#grad)" />
        </Svg>
      </Animated.View>

      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: 100 }}
      >
        {/* â”€â”€ HEADER (not sticky â€” scrolls away with the content) â”€â”€ */}
        <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
          <TouchableOpacity style={styles.iconBtn} onPress={() => nav.goBack()}>
            <BackIcon color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn}>
            <ShareIcon color="#fff" />
          </TouchableOpacity>
        </View>

        <View style={styles.titleRow}>
          <Text style={styles.screenTitle}>Replay</Text>

          <TouchableOpacity style={styles.yearPill}>
            <Text style={styles.yearText}>{currentYear}</Text>
            <ChevronDown color="#fff" />
          </TouchableOpacity>
        </View>

        {/* â”€â”€ MONTH SELECTOR â”€â”€ */}
        <ScrollView
          ref={monthScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.monthScroll}
        >
          {MONTHS.slice(0, currentMonthIdx + 1).map((m, idx) => {
            const isActive = idx === selectedMonthIdx;
            return (
              <TouchableOpacity
                key={m}
                onPress={() => setSelectedMonthIdx(idx)}
                style={styles.monthBtn}
              >
                <Text
                  style={[styles.monthText, isActive && styles.monthTextActive]}
                >
                  {m}
                </Text>
                <View style={[styles.monthDot, { opacity: isActive ? 1 : 0 }]} />
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* â”€â”€ DATA OR EMPTY STATE â”€â”€ */}
        {monthData.totalMinutes === 0 || monthData.topSongs.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>
              You didn't listen to anything in {selectedMonthName} yet.
            </Text>
          </View>
        ) : (
          <Animated.View style={{ opacity: fadeAnim }}>
            <Text style={styles.statText}>
              You listened for{" "}
              <Text style={styles.statWhite}>{displayMins}</Text>
              {"\n"}
              <Text style={styles.statSubText}>
                <Text style={styles.statWhite}>
                  {displayMins === 1 ? "minute" : "minutes"}
                </Text>{" "}
                in {selectedMonthName}.
              </Text>
            </Text>

            {/* â”€â”€ YOUR TOP SONGS â”€â”€ */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Your Top Songs</Text>
              <ChevronRight color="rgba(255,255,255,0.55)" />
            </View>

            {/* One column = 4 songs. Swipe left to see the next 4. */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              snapToInterval={snapInterval}
              snapToAlignment="start"
              decelerationRate="fast"
              disableIntervalMomentum
              contentContainerStyle={{
                paddingLeft: SIDE_PAD,
                paddingRight: COLUMN_GAP + NEXT_COLUMN_PEEK,
                gap: COLUMN_GAP,
              }}
            >
              {songColumns.map((column, colIdx) => (
                <View key={`col-${colIdx}`} style={{ width: columnWidth }}>
                  {column.map((song, rowIdx) => {
                    const globalIdx = colIdx * ROWS_PER_COLUMN + rowIdx;
                    const isLastInColumn = rowIdx === column.length - 1;

                    const imageSource =
                      typeof song.safeArt === "string"
                        ? { uri: song.safeArt }
                        : song.safeArt;

                    const playsLabel = ` â€¢ ${song.plays} ${
                      song.plays === 1 ? "Play" : "Plays"
                    }`;

                    return (
                      <TouchableOpacity
                        key={song.id ?? globalIdx}
                        style={styles.songRow}
                        activeOpacity={0.7}
                        onPress={() => loadAndPlay(monthData.topSongs, globalIdx)}
                      >
                        <Image
                          source={imageSource}
                          style={styles.songArt}
                          resizeMode="cover"
                          fadeDuration={0}
                        />

                        <View
                          style={[
                            styles.songRight,
                            !isLastInColumn && styles.songRightDivider,
                          ]}
                        >
                          <Text style={styles.songRank}>{globalIdx + 1}</Text>

                          <View style={styles.songInfo}>
                            <Text style={styles.songTitle} numberOfLines={1}>
                              {song.title}
                            </Text>
                            <View style={styles.songMetaRow}>
                              <Text style={styles.songArtist} numberOfLines={1}>
                                {song.artistName}
                              </Text>
                              <Text style={styles.songPlays} numberOfLines={1}>
                                {playsLabel}
                              </Text>
                            </View>
                          </View>
 
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ))}
            </ScrollView>
          </Animated.View>
        )}
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  // Height is set in the component (screenHeight * BG_HEIGHT_RATIO + 100)
  bgWrap: {
    position: "absolute",
    top: -100,
    left: -100,
    right: -100,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginTop: 16,
    marginBottom: 16,
  },
  screenTitle: {
    fontSize: 36,
    fontWeight: "900",
    color: "#fff",
    fontFamily: FONT,
    letterSpacing: -0.5,
  },
  yearPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.15)",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
  },
  yearText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
    fontFamily: FONT,
  },
  monthScroll: {
    paddingHorizontal: 16,
    gap: 38,
    marginBottom: 30,
    alignItems: "center",
  },
  monthBtn: {
    alignItems: "center",
    paddingVertical: 4,
    minWidth: 36,
  },
  monthText: {
    fontSize: 18,
    fontWeight: "600",
    color: "rgba(255,255,255,0.4)",
    fontFamily: FONT,
  },
  monthTextActive: { color: "#fff" },
  monthDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#fff",
    marginTop: 4,
  },
  emptyWrap: { padding: 40, marginTop: 60 },
  emptyText: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "700",
    textAlign: "center",
    fontFamily: FONT,
    lineHeight: 34,
  },
  statText: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 34,
    fontWeight: "800",
    paddingHorizontal: 16,
    marginBottom: 30,
    fontFamily: FONT,
    textAlign: "center",
    lineHeight: 44,
  },
  statSubText: {
    fontSize: 30,
    textAlign: "center",
    lineHeight: 34,
  },
  statWhite: {
    color: "#fff",
    fontWeight: "800",
  },

  // â”€â”€ YOUR TOP SONGS â”€â”€
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: SIDE_PAD,
    marginBottom: 14,
    marginTop: 10,
    gap: 4,
  },
  sectionTitle: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "700",
    fontFamily: FONT,
    letterSpacing: -0.3,
  },
  songRow: {
    flexDirection: "row",
    alignItems: "center",
    height: ROW_HEIGHT,
  },
  songArt: {
    width: ART_SIZE,
    height: ART_SIZE,
    borderRadius: 4,
    backgroundColor: "#333",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.18)",
  },
  // Right side of the row (rank + text + menu). The divider line lives here
  // so it starts after the artwork, exactly like the reference design.
  songRight: {
    flex: 1,
    height: ROW_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    marginLeft: 12,
  },
  songRightDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.2)",
  },
  songRank: {
    width: 28,
    textAlign: "center",
    color: "#fff",
    fontSize: 20,
    fontWeight: "700",
    fontFamily: FONT,
  },
  songInfo: {
    flex: 1,
    marginLeft: 8,
    marginRight: 4,
  },
  songTitle: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "500",
    fontFamily: FONT,
  },
  songMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
  },
  // Artist truncates (â€¦) first; "â€¢ 16 Plays" always stays visible next to it
  songArtist: {
    flexShrink: 1,
    color: "rgba(255,255,255,0.6)",
    fontSize: 14,
    fontFamily: FONT,
  },
  songPlays: {
    flexShrink: 0,
    color: "rgba(255,255,255,0.6)",
    fontSize: 14,
    fontFamily: FONT,
  },
  moreBtn: {
    width: 28,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
});