// src/screens/Navigation/SearchScreen.tsx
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
  Animated,
  TextInput,
  TouchableOpacity,
  FlatList,
  Image,
  Keyboard,
  BackHandler,
  Modal,
  Pressable,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { vars } from "nativewind";

import { useTheme } from "../core/hooks/useTheme";
import TopStatusGlass from "./TopStatusGlass";
import { useMediaStore } from "../core/stores/mediaStore";
import { useAudioPlayer } from "../core/hooks/useAudioPlayer";
import { useArtworkCache } from "../core/hooks/useArtworkCache";
import { showToast } from "../core/utils/toast";

import { MUSIC_VIDEOS, MusicVideo } from "../core/data/musicVideos";
import { useVideoStore } from "../core/stores/videoStore";

const DEFAULT_COLORS = {
  background: "#000000",
  surface: "#1c1c1e",
  border: "#3a3a3c",
  text: "#ffffff",
  textSecondary: "#a1a1aa",
  primary: "#f92c47",
};

const SEARCH_ICON = require("../../assets/images/search.png");
const MORE_ICON = require("../../assets/apple/moreicon.png");
const MUSIC_DEFAULT_PNG = require("../../assets/images/musicdefault.png");

const STORAGE_RECENT = "@search_recent_songs";
const IDLE_OFFSET = 65;
const MAX_RECENT = 10;
const HIT_SLOP = {
  top: 10,
  bottom: 10,
  left: 10,
  right: 10,
};

const SEARCH_BAR_SHADOW = {
  shadowColor: "#000",
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.15,
  shadowRadius: 8,
  elevation: 4,
};

const EMPTY_SONGS: any[] = [];
const EMPTY_FAVORITES: Record<string, boolean> = {};
const EMPTY_RECENT: any[] = [];

type SearchResult =
  | {
      type: "song";
      data: any;
    }
  | {
      type: "video";
      data: MusicVideo;
    };

const VIDEO_KEYWORDS = [
  "video",
  "videos",
  "music video",
  "music videos",
  "clip",
  "clips",
  "movie",
  "movies",
  "watch",
  "hd",
  "4k",
];

const isVideoSearch = (query: string): boolean => {
  const q = query.trim().toLowerCase();

  if (!q) return false;

  return VIDEO_KEYWORDS.some((keyword) => q.includes(keyword));
};

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const { loadAndPlay } = useAudioPlayer();

  const themeRaw = useTheme() as any;

  const base =
    themeRaw && typeof themeRaw === "object" && themeRaw.background
      ? themeRaw
      : themeRaw?.colors && typeof themeRaw.colors === "object"
        ? themeRaw.colors
        : themeRaw?.theme && typeof themeRaw.theme === "object"
          ? themeRaw.theme
          : {};

  const COLORS = {
    ...DEFAULT_COLORS,
    ...base,
  };

  const themeVars = useMemo(
    () =>
      vars({
        "--color-background": COLORS.background,
        "--color-surface": COLORS.surface,
        "--color-border": COLORS.border,
        "--color-text": COLORS.text,
        "--color-text-secondary": COLORS.textSecondary,
        "--color-primary": COLORS.primary,
      }),
    [
      COLORS.background,
      COLORS.surface,
      COLORS.border,
      COLORS.text,
      COLORS.textSecondary,
      COLORS.primary,
    ],
  );

  // --- Media store ---
  const songs = useMediaStore((state: any) => state.songs ?? EMPTY_SONGS);

  const favorites = useMediaStore(
    (state: any) => state.favoritesSong ?? EMPTY_FAVORITES,
  );

  const toggleFavorite = useMediaStore(
    (state: any) => state.toggleSongFavorite,
  );

  const { artworkMap } = useArtworkCache(songs);

  // --- Video store ---
  const videoFavorites = useVideoStore(
    (state: any) => state.favourites ?? EMPTY_FAVORITES,
  );

  const playQueue = useVideoStore((state: any) => state.playQueue);

  // --- Search state ---
  const [isSearching, setIsSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
 const searchInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [recentSearches, setRecentSearches] = useState<any[]>(EMPTY_RECENT);

  // --- Song popup state ---
  const [selectedSong, setSelectedSong] = useState<any>(null);
  const [songModalVisible, setSongModalVisible] = useState(false);

  // --- Video popup state ---
  const [selectedVideo, setSelectedVideo] = useState<MusicVideo | null>(null);
  const [videoModalVisible, setVideoModalVisible] = useState(false);

  // Debounce typing
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
    }, 150);

    return () => clearTimeout(timer);
  }, [query]);

  // Load recent searches once
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_RECENT);

        if (stored && !cancelled) {
          const parsed = JSON.parse(stored);
          setRecentSearches(Array.isArray(parsed) ? parsed : []);
        }
      } catch (error) {
        console.warn("[Search] Could not load recent searches:", error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Clean idle state on mount
  useEffect(() => {
    setIsSearching(false);
  }, []);

  // Release focus when keyboard closes
  useEffect(() => {
    const subscription = Keyboard.addListener("keyboardDidHide", () => {
      searchInputRef.current?.blur();
    });

    return () => subscription.remove();
  }, []);

  const handleBack = useCallback(() => {
    setIsSearching(false);
    setQuery("");
    setDebouncedQuery("");
    searchInputRef.current?.blur();
    Keyboard.dismiss();
  }, []);

  // Android hardware back
  useEffect(() => {
    const onBackPress = () => {
      if (songModalVisible) {
        setSongModalVisible(false);
        return true;
      }

      if (videoModalVisible) {
        setVideoModalVisible(false);
        return true;
      }

      if (isSearching) {
        handleBack();
        return true;
      }

      return false;
    };

    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      onBackPress,
    );

    return () => subscription.remove();
  }, [isSearching, songModalVisible, videoModalVisible, handleBack]);

  const addToRecent = useCallback((item: any) => {
    if (!item?.id) return;

    setRecentSearches((previous) => {
      const updated = [
        item,
        ...previous.filter((recent) => String(recent?.id) !== String(item.id)),
      ].slice(0, MAX_RECENT);

      AsyncStorage.setItem(STORAGE_RECENT, JSON.stringify(updated)).catch(
        (error) =>
          console.warn("[Search] Could not save recent searches:", error),
      );

      return updated;
    });
  }, []);

  const handleClearRecent = useCallback(() => {
    setRecentSearches([]);

    AsyncStorage.removeItem(STORAGE_RECENT).catch((error) =>
      console.warn("[Search] Could not clear recent searches:", error),
    );
  }, []);

  const clearInput = useCallback(() => {
    setQuery("");
    setDebouncedQuery("");
    searchInputRef.current?.focus();
  }, []);

  const handleFocus = useCallback(() => {
    setIsSearching(true);
  }, []);

  // --- Combined search: songs + music videos ---
  const hasQuery = debouncedQuery.trim().length > 0;

  const searchResults = useMemo<SearchResult[]>(() => {
    const rawQuery = debouncedQuery.trim().toLowerCase();
    const query = rawQuery.replace(/\s+/g, " ");

    if (!query) return [];

    const words = query.split(" ").filter(Boolean);
    const videoPriority = isVideoSearch(query);

    const matchesQuery = (value: any) => {
      const text = String(value ?? "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();

      if (!text) return false;

      if (text.includes(query)) return true;

      return words.some((word) => word.length >= 2 && text.includes(word));
    };

    const songMatches: SearchResult[] = songs
      .filter((song: any) =>
        [song?.title, song?.artist, song?.album, song?.filename].some(
          matchesQuery,
        ),
      )
      .map((song) => ({
        type: "song" as const,
        data: song,
      }));

    const videoMatches: SearchResult[] = MUSIC_VIDEOS.filter(
      (video: MusicVideo) => [video?.title, video?.artist].some(matchesQuery),
    ).map((video) => ({
      type: "video" as const,
      data: video,
    }));

    if (videoPriority) {
      return [...videoMatches, ...songMatches];
    }

    return [...songMatches, ...videoMatches];
  }, [songs, debouncedQuery]);

  const videoResults = useMemo(
    () => searchResults.filter((result) => result.type === "video"),
    [searchResults],
  );

  const songResults = useMemo(
    () => searchResults.filter((result) => result.type === "song"),
    [searchResults],
  );

  const shouldShowVideoSection =
    hasQuery &&
    (isVideoSearch(debouncedQuery) || videoResults.length > 0);

  // --- Suggestions ---
  const searchSuggestions = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();

    if (!q) return [];

    const suggestions = new Set<string>();

    for (const result of searchResults) {
      const item = result.data;

      const fields = [item?.title, item?.artist, item?.album];

      for (const field of fields) {
        if (!field) continue;

        const value = String(field).toLowerCase();

        if (!value.includes(q)) continue;

        const words = String(field).split(/\s+/);
        const index = words.findIndex((word) =>
          word.toLowerCase().includes(q),
        );

        if (index === -1) continue;

        const clean = words
          .slice(index, index + 4)
          .join(" ")
          .replace(/[-,()]/g, "")
          .trim();

        if (clean.length > 1 && clean.toLowerCase() !== q) {
          suggestions.add(clean);
        }
      }

      if (suggestions.size >= 5) break;
    }

    return Array.from(suggestions);
  }, [searchResults, debouncedQuery]);

  // --- Song playback ---
  const playSong = useCallback(
    async (song: any) => {
      if (!song?.id) return;

      addToRecent(song);

      const list = hasQuery
        ? searchResults
            .filter((result) => result.type === "song")
            .map((result) => result.data)
        : recentSearches;

      const index = list.findIndex(
        (item) => String(item?.id) === String(song.id),
      );

      const queueToPlay = index >= 0 ? list : [song];
      const playIndex = index >= 0 ? index : 0;

      Keyboard.dismiss();

      try {
        await loadAndPlay(queueToPlay, playIndex);
      } catch (error) {
        console.warn("[Search] Song playback failed:", error);
        showToast("Playback failed");
      }
    },
    [addToRecent, hasQuery, searchResults, recentSearches, loadAndPlay],
  );

  // --- Video playback ---
  const playVideo = useCallback(
    (video: MusicVideo) => {
      if (!video?.id) return;

      Keyboard.dismiss();

      if (typeof playQueue === "function") {
        playQueue([video], 0);
        return;
      }

      showToast("Video playback is not available");
    },
    [playQueue],
  );

  // --- Song popup ---
  const openSongPopup = useCallback((song: any) => {
    Keyboard.dismiss();
    setSelectedSong(song);
    setSongModalVisible(true);
  }, []);

  const closeSongPopup = useCallback(() => {
    setSongModalVisible(false);
    setTimeout(() => setSelectedSong(null), 300);
  }, []);

  const handlePlayNext = useCallback(() => {
    if (!selectedSong) return;

    showToast(`"${selectedSong.title}" will play next`);
    closeSongPopup();
  }, [selectedSong, closeSongPopup]);

  const handleAddToLibrary = useCallback(() => {
    if (!selectedSong) return;

    showToast(`"${selectedSong.title}" added to library`);
    closeSongPopup();
  }, [selectedSong, closeSongPopup]);

  const handleToggleFavourite = useCallback(() => {
    if (!selectedSong) return;

    const isFavourite = !!favorites[String(selectedSong.id)];

    if (typeof toggleFavorite === "function") {
      toggleFavorite(selectedSong.id);
    }

    showToast(isFavourite ? "Removed from Favourites" : "Added to Favourites");

    closeSongPopup();
  }, [selectedSong, favorites, toggleFavorite, closeSongPopup]);

  // --- Video popup ---
  const openVideoPopup = useCallback((video: MusicVideo) => {
    Keyboard.dismiss();
    setSelectedVideo(video);
    setVideoModalVisible(true);
  }, []);

  const closeVideoPopup = useCallback(() => {
    setVideoModalVisible(false);
    setTimeout(() => setSelectedVideo(null), 300);
  }, []);

  const handleVideoPlayNext = useCallback(() => {
    if (!selectedVideo) return;

    if (typeof playQueue === "function") {
      playQueue([selectedVideo], 0);
      showToast("Playing next");
    } else {
      showToast("Play Next is not available");
    }

    closeVideoPopup();
  }, [selectedVideo, playQueue, closeVideoPopup]);

  const handleVideoFavourite = useCallback(() => {
    if (!selectedVideo) return;

    const isFavourite = !!videoFavorites[String(selectedVideo.id)];

    showToast(
      isFavourite
        ? "Already in favourites"
        : "Favourite videos are managed in Music Videos",
    );

    closeVideoPopup();
  }, [selectedVideo, videoFavorites, closeVideoPopup]);

  // --- Animations ---
  const backIconOpacity = useRef(new Animated.Value(0)).current;

  const backIconScale = useRef(new Animated.Value(0.8)).current;

  const searchOffset = useRef(new Animated.Value(IDLE_OFFSET)).current;

  useEffect(() => {
    Animated.timing(searchOffset, {
      toValue: isSearching ? 0 : IDLE_OFFSET,
      duration: 220,
      useNativeDriver: true,
    }).start();

    if (isSearching) {
      Animated.parallel([
        Animated.timing(backIconOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.spring(backIconScale, {
          toValue: 1,
          friction: 8,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      backIconOpacity.setValue(0);
      backIconScale.setValue(0.8);
    }
  }, [isSearching, backIconOpacity, backIconScale, searchOffset]);

  const selectedSongArt = selectedSong
    ? (selectedSong.artwork ??
      selectedSong.artworkUri ??
      artworkMap[String(selectedSong.id)])
    : null;

  const isSelectedSongFavourite = selectedSong
    ? !!favorites[String(selectedSong.id)]
    : false;

  // --- Row renderer ---
  const renderSearchRow = useCallback(
    ({ item, index }: { item: SearchResult; index: number }) => {
      const isLast = index === searchResults.length - 1;

      if (item.type === "video") {
        const video = item.data;

        return (
          <View>
            <View className="flex-row items-center py-[12px]">
              <TouchableOpacity
                className="flex-1 flex-row items-center"
                activeOpacity={0.7}
                onPress={() => playVideo(video)}
                onLongPress={() => openVideoPopup(video)}
                delayLongPress={350}
              >
                <Image
                  source={{ uri: video.thumbnail }}
                  className="h-[56px] w-[96px] rounded-[6px] bg-surface"
                  resizeMode="cover"
                />

                <View className="ml-[14px] mr-[10px] flex-1">
                  <Text
                    numberOfLines={1}
                    className="mb-[2px] text-[16px] font-semibold font-sans text-content"
                  >
                    {video.title || "Unknown video"}
                  </Text>

                  <Text
                    numberOfLines={1}
                    className="mt-[1px] text-[13px] font-normal font-sans text-muted"
                  >
                    Music Video • {video.artist || "Unknown Artist"}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => openVideoPopup(video)}
                hitSlop={HIT_SLOP}
              >
                <Image
                  source={MORE_ICON}
                  className="h-[18px] w-[18px]"
                  resizeMode="contain"
                  style={{
                    tintColor: COLORS.textSecondary,
                  }}
                />
              </TouchableOpacity>
            </View>

            {!isLast && <View className="ml-[110px] h-hairline bg-line" />}
          </View>
        );
      }

      const song = item.data;

      const artwork =
        song?.artwork ?? song?.artworkUri ?? artworkMap[String(song?.id)];

      return (
        <View>
          <View className="flex-row items-center py-[12px]">
            <TouchableOpacity
              className="flex-1 flex-row items-center"
              activeOpacity={0.7}
              onPress={() => playSong(song)}
            >
              <Image
                source={artwork ? { uri: artwork } : MUSIC_DEFAULT_PNG}
                className="h-[56px] w-[56px] rounded-[6px] bg-surface"
              />

              <View className="ml-[14px] mr-[10px] flex-1">
                <Text
                  numberOfLines={1}
                  className="mb-[2px] text-[16px] font-semibold font-sans text-content"
                >
                  {song?.title || "Unknown"}
                </Text>

                <Text
                  numberOfLines={1}
                  className="mt-[1px] text-[13px] font-normal font-sans text-muted"
                >
                  Song • {song?.artist || "Unknown Artist"}
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => openSongPopup(song)}
              hitSlop={HIT_SLOP}
            >
              <Image
                source={MORE_ICON}
                className="h-[18px] w-[18px]"
                resizeMode="contain"
                style={{
                  tintColor: COLORS.textSecondary,
                }}
              />
            </TouchableOpacity>
          </View>

          {!isLast && <View className="ml-[70px] h-hairline bg-line" />}
        </View>
      );
    },
    [
      searchResults,
      artworkMap,
      COLORS.textSecondary,
      playSong,
      playVideo,
      openSongPopup,
      openVideoPopup,
    ],
  );

  const renderRecentRow = useCallback(
    ({ item, index }: { item: any; index: number }) => {
      const isLast = index === recentSearches.length - 1;

      const isVideo = item?.type === "video";
      const data = item?.data ?? item;

      const artwork = isVideo
        ? data?.thumbnail
        : (data?.artwork ?? data?.artworkUri ?? artworkMap[String(data?.id)]);

      return (
        <View>
          <View className="flex-row items-center py-[12px]">
            <TouchableOpacity
              className="flex-1 flex-row items-center"
              activeOpacity={0.7}
              onPress={() => (isVideo ? playVideo(data) : playSong(data))}
            >
              <Image
                source={
                  isVideo
                    ? { uri: artwork }
                    : artwork
                      ? { uri: artwork }
                      : MUSIC_DEFAULT_PNG
                }
                className={
                  isVideo
                    ? "h-[56px] w-[96px] rounded-[6px] bg-surface"
                    : "h-[56px] w-[56px] rounded-[6px] bg-surface"
                }
                resizeMode={isVideo ? "cover" : undefined}
              />

              <View className="ml-[14px] mr-[10px] flex-1">
                <Text
                  numberOfLines={1}
                  className="mb-[2px] text-[16px] font-semibold font-sans text-content"
                >
                  {data?.title || "Unknown"}
                </Text>

                <Text
                  numberOfLines={1}
                  className="mt-[1px] text-[13px] font-normal font-sans text-muted"
                >
                  {isVideo ? "Music Video" : "Song"} •{" "}
                  {data?.artist || "Unknown Artist"}
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() =>
                isVideo ? openVideoPopup(data) : openSongPopup(data)
              }
              hitSlop={HIT_SLOP}
            >
              <Image
                source={MORE_ICON}
                className="h-[18px] w-[18px]"
                resizeMode="contain"
                style={{
                  tintColor: COLORS.textSecondary,
                }}
              />
            </TouchableOpacity>
          </View>

          {!isLast && (
            <View
              className={
                isVideo
                  ? "ml-[110px] h-hairline bg-line"
                  : "ml-[70px] h-hairline bg-line"
              }
            />
          )}
        </View>
      );
    },
    [
      recentSearches,
      artworkMap,
      COLORS.textSecondary,
      playSong,
      playVideo,
      openSongPopup,
      openVideoPopup,
    ],
  );

  const listHeader = hasQuery ? (
    <View className="mb-[16px]">
      {shouldShowVideoSection && videoResults.length > 0 && (
        <>
          <Text className="mb-[8px] text-[20px] font-bold font-sans tracking-[-0.4px] text-content">
            Music Videos
          </Text>

          {videoResults.slice(0, 5).map((result) => {
            const video = result.data;

            return (
              <TouchableOpacity
                key={`video-${video.id}`}
                className="flex-row items-center py-[10px]"
                activeOpacity={0.7}
                onPress={() => playVideo(video)}
              >
                <Image
                  source={{ uri: video.thumbnail }}
                  className="mr-[12px] h-[52px] w-[92px] rounded-[6px] bg-surface"
                  resizeMode="cover"
                />

                <View className="flex-1">
                  <Text
                    numberOfLines={1}
                    className="text-[16px] font-semibold font-sans text-content"
                  >
                    {video.title || "Unknown video"}
                  </Text>

                  <Text
                    numberOfLines={1}
                    className="mt-[2px] text-[13px] font-sans text-muted"
                  >
                    Music Video • {video.artist || "Unknown Artist"}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}

          <View className="my-[12px] h-hairline bg-line" />
        </>
      )}

      {searchSuggestions.length > 0 && (
        <>
          <Text className="mb-[6px] text-[14px] font-semibold text-muted">
            Suggestions
          </Text>

          {searchSuggestions.map((suggestion) => (
            <TouchableOpacity
              key={suggestion}
              className="flex-row items-center py-[10px]"
              onPress={() => {
                setQuery(suggestion);
                setDebouncedQuery(suggestion);
              }}
            >
              <Image
                source={SEARCH_ICON}
                className="mr-[12px] h-[18px] w-[18px]"
                resizeMode="contain"
                style={{
                  tintColor: COLORS.textSecondary,
                }}
              />

              <Text
                numberOfLines={1}
                className="text-[16px] font-sans text-content"
              >
                {suggestion}
              </Text>
            </TouchableOpacity>
          ))}
        </>
      )}
    </View>
  ) : recentSearches.length > 0 ? (
    <View className="mb-[16px] mt-[8px] flex-row items-center justify-between">
      <Text className="text-[22px] font-bold font-sans tracking-[-0.4px] text-content">
        Recently Searched
      </Text>

      <TouchableOpacity onPress={handleClearRecent} hitSlop={HIT_SLOP}>
        <Text className="text-[16px] font-medium font-sans text-primary">
          Clear
        </Text>
      </TouchableOpacity>
    </View>
  ) : null;

  const listEmpty = hasQuery ? (
    <View className="items-center py-[40px]">
      <Text className="text-[16px] font-sans text-muted">No results found</Text>
    </View>
  ) : null;

  return (
    <View className="flex-1 bg-background" style={themeVars}>
      {/* Title row */}
      {!isSearching && (
        <View
          className="absolute left-0 right-0 top-0 z-[5] flex-row items-center justify-between px-[16px] pb-[8px]"
          style={{
            paddingTop: insets.top + 8,
          }}
        >
          <Text className="text-[34px] font-extrabold font-sans tracking-[-0.5px] text-content">
            Search
          </Text>

          <TouchableOpacity
            className="h-[44px] w-[44px] items-center justify-center gap-[3px] rounded-full border-hairline border-line bg-surface"
            activeOpacity={0.7}
            onPress={() => {
              // Add your menu action here.
            }}
          >
            <View className="h-[4px] w-[4px] rounded-full bg-content" />
            <View className="h-[4px] w-[4px] rounded-full bg-content" />
            <View className="h-[4px] w-[4px] rounded-full bg-content" />
          </TouchableOpacity>
        </View>
      )}

      {/* Search bar */}
      <View
        className="absolute left-0 right-0 z-10 px-[16px]"
        style={{
          top: insets.top + 10,
        }}
      >
        <Animated.View
          style={{
            transform: [
              {
                translateY: searchOffset,
              },
            ],
          }}
        >
          <View
            className="h-[54px] flex-row items-center rounded-[12px] bg-surface px-[16px]"
            style={SEARCH_BAR_SHADOW}
          >
            {isSearching && (
              <View className="mr-[10px]">
                <Animated.View
                  style={{
                    opacity: backIconOpacity,
                    transform: [
                      {
                        scale: backIconScale,
                      },
                    ],
                  }}
                >
                  <TouchableOpacity onPress={handleBack} hitSlop={10}>
                    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
                      <Path
                        d="M19 11H7.83l4.88-4.88c.39-.39.39-1.03 0-1.42a.996.996 0 0 0-1.41 0l-6.59 6.59a.996.996 0 0 0 0 1.41l6.59 6.59a.996.996 0 1 0 1.41-1.41L7.83 13H19c.55 0 1-.45 1-1s-.45-1-1-1"
                        fill={COLORS.text}
                      />
                    </Svg>
                  </TouchableOpacity>
                </Animated.View>
              </View>
            )}

            <TextInput
              ref={searchInputRef}
              className="flex-1 py-0 text-[17px] font-normal font-sans text-content"
              placeholder="Artists, Songs, Albums, Videos..."
              placeholderTextColor={COLORS.textSecondary}
              value={query}
              onChangeText={setQuery}
              onFocus={handleFocus}
              autoFocus={false}
              returnKeyType="search"
              onSubmitEditing={() => Keyboard.dismiss()}
              autoCorrect={false}
              autoCapitalize="none"
              selectionColor={COLORS.primary}
            />

            {isSearching && query.length > 0 && (
              <TouchableOpacity onPress={clearInput} hitSlop={HIT_SLOP}>
                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M18 6L6 18M6 6l12 12"
                    stroke={COLORS.textSecondary}
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              </TouchableOpacity>
            )}

            {!isSearching && (
              <Image
                source={SEARCH_ICON}
                className="ml-[8px] h-[20px] w-[20px]"
                resizeMode="contain"
                style={{
                  tintColor: COLORS.textSecondary,
                }}
              />
            )}
          </View>
        </Animated.View>
      </View>

      {/* Results / recents */}
      {isSearching && (
        <FlatList
          data={hasQuery ? searchResults : recentSearches}
          keyExtractor={(item: any, index: number) =>
            item?.type === "video"
              ? `video-${item?.data?.id ?? index}`
              : `song-${item?.data?.id ?? item?.id ?? index}`
          }
          renderItem={hasQuery ? renderSearchRow : renderRecentRow}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={listEmpty}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={12}
          windowSize={7}
          removeClippedSubviews
          contentContainerClassName="px-[16px]"
          contentContainerStyle={{
            paddingTop: insets.top + 10 + 70,
            paddingBottom: insets.bottom + 120,
          }}
        />
      )}

      {/* Song options popup */}
      <Modal
        visible={songModalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeSongPopup}
      >
        <Pressable
          className="flex-1 justify-end bg-black/50"
          style={themeVars}
          onPress={closeSongPopup}
        >
          <Pressable
            className="rounded-t-[20px] border-t border-line bg-surface px-[20px] pb-[40px]"
            onPress={(event) => event.stopPropagation()}
          >
            <View className="mb-[20px] mt-[10px] h-[5px] w-[40px] self-center rounded-[3px] bg-line" />

            {selectedSong && (
              <>
                <View className="mb-[16px] flex-row items-center">
                  <Image
                    source={
                      selectedSongArt
                        ? { uri: selectedSongArt }
                        : MUSIC_DEFAULT_PNG
                    }
                    className="h-[64px] w-[64px] rounded-[8px] bg-background"
                  />

                  <View className="ml-[14px] flex-1">
                    <Text
                      numberOfLines={1}
                      className="text-[17px] font-semibold font-sans text-content"
                    >
                      {selectedSong.title || "Unknown"}
                    </Text>

                    <Text
                      numberOfLines={1}
                      className="mt-[2px] text-[14px] font-sans text-muted"
                    >
                      {selectedSong.artist || "Unknown Artist"}
                    </Text>

                    <Text
                      numberOfLines={1}
                      className="mt-[2px] text-[13px] font-sans text-muted"
                    >
                      {selectedSong.album || "Unknown Album"}
                    </Text>
                  </View>
                </View>

                <View className="mb-[8px] h-hairline bg-line" />

                <TouchableOpacity
                  className="px-[4px] py-[14px]"
                  onPress={handlePlayNext}
                >
                  <Text className="text-[16px] font-sans text-content">
                    Play next
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  className="px-[4px] py-[14px]"
                  onPress={handleAddToLibrary}
                >
                  <Text className="text-[16px] font-sans text-content">
                    Add to Library
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  className="px-[4px] py-[14px]"
                  onPress={handleToggleFavourite}
                >
                  <Text className="text-[16px] font-sans text-content">
                    {isSelectedSongFavourite ? "Undo favourite" : "Favourite"}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Video options popup */}
      <Modal
        visible={videoModalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeVideoPopup}
      >
        <Pressable
          className="flex-1 justify-end bg-black/50"
          style={themeVars}
          onPress={closeVideoPopup}
        >
          <Pressable
            className="rounded-t-[20px] border-t border-line bg-surface px-[20px] pb-[40px]"
            onPress={(event) => event.stopPropagation()}
          >
            <View className="mb-[20px] mt-[10px] h-[5px] w-[40px] self-center rounded-[3px] bg-line" />

            {selectedVideo && (
              <>
                <Text
                  numberOfLines={1}
                  className="text-[17px] font-semibold font-sans text-content"
                >
                  {selectedVideo.title || "Unknown video"}
                </Text>

                <Text
                  numberOfLines={1}
                  className="mt-[2px] text-[14px] font-sans text-muted"
                >
                  {selectedVideo.artist || "Unknown Artist"}
                </Text>

                <View className="my-[10px] h-hairline bg-line" />

                <TouchableOpacity
                  className="py-[14px]"
                  onPress={() => {
                    playVideo(selectedVideo);
                    closeVideoPopup();
                  }}
                >
                  <Text className="text-[16px] font-sans text-content">
                    Play video
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  className="py-[14px]"
                  onPress={handleVideoPlayNext}
                >
                  <Text className="text-[16px] font-sans text-content">
                    Play next
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  className="py-[14px]"
                  onPress={handleVideoFavourite}
                >
                  <Text className="text-[16px] font-sans text-content">
                    {videoFavorites[String(selectedVideo.id)]
                      ? "Undo favourite"
                      : "Favourite"}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      <TopStatusGlass />
    </View>
  );
}