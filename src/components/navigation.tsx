// src/components/Navbar/navigation.tsx
import React, { useEffect, useState } from "react";
import { useRef } from "react";
import {
  NavigationContainer,
  DefaultTheme,
  DarkTheme,
  useNavigationState,
  CommonActions,
  StackActions,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import * as Sentry from "@sentry/react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { ScrollView } from "react-native";
import {
  View,
  Text,
  StyleSheet,
  Image,
  Pressable,
  Linking,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as SplashScreen from "expo-splash-screen";
import * as ScreenOrientation from "expo-screen-orientation";
import * as ExpoBlur from "expo-blur";

import { playerExpansionShared } from "../core/navigation/playerAnimation";
import { navigationRef } from "../core/navigation/navigationService";
import { RootStackParamList, TabParamList } from "../core/navigation/types";

import { APP_FONT_FAMILY } from "../core/utils/globalFont";
import { RadioIcon, SearchIcon } from "../icons/Icons";
import { navigationIntegration } from "../core/navigation/sentryNavigation";
import HomeScreen from "./pages/Home/Home";
import NewScreen from "./pages/New/NewScreen";
import RadioScreen from "./pages/Redio/RadioScreen";
import SearchScreen from "./pages/Search/SearchScreen";
import SongsScreen from "./pages/Library/Song";
import SettingsScreen from "./pages/Library/settings/Settings";
import QueueScreen from "./pages/Player/Queue";
import FavouriteSongsScreen from "./pages/Library/FavouriteSongs";
import PlaylistsScreen from "./pages/Library/Playlist";
import PlaylistDetailsScreen from "./pages/Library/PlaylistDetails";
import YourEssentialsScreen from "./pages/Home/YourEssentials";
import LibraryScreen from "./pages/Library/Library";
import AccountScreen from "./pages/Library/settings/Account";
import MusicVideosScreen from "./pages/Library/Video";
import AlbumScreen from "./pages/Library/Album";
import AlbumDetailsScreen from "./pages/Library/AlbumDetails";
import ArtistsScreen from "./pages/Library/Artist";
import ArtistDetailsScreen from "./pages/Library/ArtistDetails";
import ReplayScreen from "./pages/Home/ReplayScreen";
// ✅ FIX: Static import for the fullscreen player instead of dynamic require()
import { FullscreenPlayer } from "./pages/Player/Fullscreen";

import MiniPlayer from "./pages/Player/MiniPlayer";
import VideoPlayerHost from "./pages/Library/VideoPlayerHost";
import { useTheme } from "../core/hooks/useTheme";
import { useSettingsStore } from "../core/stores/settingsStore";
import { useMediaStore } from "../core/stores/mediaStore";
import { MUSIC_VIDEOS, refreshMusicVideos } from "../core/data/musicVideos";

import { useVideoStore } from "../core/stores/videoStore";
import {
  REMOTE_ALBUMS,
  findSongByNumericId,
  findSongById,
  findAlbumByNumericId,
  findAlbumById,
  findAlbumForSong,
} from "../core/services/api/remoteAlbums";
import { refreshRemoteAlbums } from "../core/services/api/remoteCatalog";
void SplashScreen.preventAutoHideAsync().catch(() => { });

const BlurView = ExpoBlur.BlurView;
const BlurTargetView: React.ComponentType<any> | undefined = (ExpoBlur as any)
  .BlurTargetView;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

// Let the UI thread process touches/frames between heavy JS work
const yieldToUI = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function getNavbarHeight(): number {
  return (StyleSheet.flatten(styles.barRow).height as number) ?? 56;
}

function getNavbarBottomMargin(): number {
  return (StyleSheet.flatten(styles.barRow).bottom as number) ?? 0;
}

function useGlassTabBarSpace() {
  const insets = useSafeAreaInsets();
  return getNavbarHeight() + getNavbarBottomMargin() + insets.bottom + 12;
}

// ── tab icons ──────────────────────────────────────────────
const HOME_ICON_PNG = require("../../assets/icons/home.png");
const LIBRARY_ICON_PNG = require("../../assets/images/library.png");
const GRID_ICON_PNG = require("../../assets/images/grid.png");

// ===========================================================
// ✅ PER-TAB STYLE CONFIG
// ===========================================================
type NavItemStyle = {
  size: number;
  gap: number;
  marginTop: number;
  iconMarginBottom?: number;
  labelMarginBottom?: number;
  paddingTop: number;
  paddingBottom: number;
  labelSize: number;
};

const HOME_STYLE: NavItemStyle = {
  size: 26.5,
  gap: 0,
  marginTop: 0,
  paddingTop: 0,
  paddingBottom: 0,
  labelSize: 11,
};

const NEW_STYLE: NavItemStyle = {
  size: 21,
  gap: -1,
  marginTop: 4,
  paddingTop: 0,
  paddingBottom: 0,
  labelSize: 11,
};

const RADIO_STYLE: NavItemStyle = {
  size: 35,
  gap: 0,
  marginTop: -3,
  iconMarginBottom: 0,
  labelMarginBottom: 8,
  paddingTop: 0,
  paddingBottom: 0,
  labelSize: 11,
};

const LIBRARY_STYLE: NavItemStyle = {
  size: 25,
  gap: 0,
  marginTop: 0,
  paddingTop: 0,
  paddingBottom: 0,
  labelSize: 11,
};

const SEARCH_STYLE: NavItemStyle = {
  size: 23,
  gap: 1,
  marginTop: 0,
  paddingTop: 0,
  paddingBottom: 0,
  labelSize: 11,
};

type NavItemName = "Home" | "New" | "Radio" | "Library" | "Search";

const TAB_ITEMS: {
  name: NavItemName;
  label: string;
  tabIndex: number;
  style: NavItemStyle;
  icon: (color: string, size: number) => React.ReactNode;
}[] = [
    {
      name: "Home",
      label: "Home",
      tabIndex: 0,
      style: HOME_STYLE,
      icon: (c, s) => (
        <Image
          source={HOME_ICON_PNG}
          style={{ width: s, height: s, tintColor: c }}
          resizeMode="contain"
          fadeDuration={0}
        />
      ),
    },
    {
      name: "New",
      label: "New",
      tabIndex: 1,
      style: NEW_STYLE,
      icon: (c, s) => (
        <Image
          source={GRID_ICON_PNG}
          style={{ width: s, height: s, tintColor: c }}
          resizeMode="contain"
          fadeDuration={0}
        />
      ),
    },
    {
      name: "Radio",
      label: "Radio",
      tabIndex: 2,
      style: RADIO_STYLE,
      icon: (c, s) => <RadioIcon size={s} color={c} />,
    },
    {
      name: "Library",
      label: "Library",
      tabIndex: 3,
      style: LIBRARY_STYLE,
      icon: (c, s) => (
        <Image
          source={LIBRARY_ICON_PNG}
          style={{ width: s, height: s, tintColor: c }}
          resizeMode="contain"
          fadeDuration={0}
        />
      ),
    },
    {
      name: "Search",
      label: "Search",
      tabIndex: 4,
      style: SEARCH_STYLE,
      icon: (c, s) => <SearchIcon size={s} color={c} />,
    },
  ];

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();
const LibraryStack = createNativeStackNavigator();
const HomeStack = createNativeStackNavigator();
const NewStack = createNativeStackNavigator();
const RadioStack = createNativeStackNavigator();
const SearchStack = createNativeStackNavigator();

// ---------------------------------------------------------------------------
// Navigators
// ---------------------------------------------------------------------------
function HomeStackNavigator() {
  return (
    <HomeStack.Navigator id="HomeStack" screenOptions={{ headerShown: false }}>
      <HomeStack.Screen name="HomeMain" component={HomeScreen} />
      <HomeStack.Screen
        name="Songs"
        component={SongsScreen}
        options={{ animation: "slide_from_right" }}
      />
      <HomeStack.Screen
        name="Albums"
        component={AlbumScreen}
        options={{ animation: "slide_from_right" }}
      />
      <HomeStack.Screen
        name="AlbumDetails"
        component={AlbumDetailsScreen}
        options={{ animation: "slide_from_right" }}
      />
      <HomeStack.Screen
        name="FavouriteSongs"
        component={FavouriteSongsScreen}
        options={{ animation: "slide_from_right" }}
      />
      <HomeStack.Screen
        name="MusicVideos"
        component={MusicVideosScreen}
        options={{ animation: "slide_from_right" }}
      />
      <HomeStack.Screen
        name="Artists"
        component={ArtistsScreen}
        options={{ animation: "slide_from_right" }}
      />
      <HomeStack.Screen
        name="ArtistDetails"
        component={ArtistDetailsScreen}
        options={{ animation: "slide_from_right" }}
      />
      <HomeStack.Screen
        name="YourEssentials"
        component={YourEssentialsScreen}
        options={{ animation: "slide_from_right" }}
      />
      <HomeStack.Screen
        name="ReplayScreen"
        component={ReplayScreen}
        options={{ animation: "fade" }} // Fade looks best for this gradient screen
      />
    </HomeStack.Navigator>
  );
}

function NewStackNavigator() {
  return (
    <NewStack.Navigator id="NewStack" screenOptions={{ headerShown: false }}>
      <NewStack.Screen name="NewMain" component={NewScreen} />
    </NewStack.Navigator>
  );
}

function RadioStackNavigator() {
  return (
    <RadioStack.Navigator
      id="RadioStack"
      screenOptions={{ headerShown: false }}
    >
      <RadioStack.Screen name="RadioMain" component={RadioScreen} />
    </RadioStack.Navigator>
  );
}

function SearchStackNavigator() {
  return (
    <SearchStack.Navigator
      id="SearchStack"
      screenOptions={{ headerShown: false }}
    >
      <SearchStack.Screen name="SearchMain" component={SearchScreen} />
    </SearchStack.Navigator>
  );
}

function LibraryStackNavigator() {
  return (
    <LibraryStack.Navigator
      id="LibraryStack"
      screenOptions={{ headerShown: false }}
    >
      <LibraryStack.Screen name="LibraryMain" component={LibraryScreen} />
      <LibraryStack.Screen
        name="Songs"
        component={SongsScreen}
        options={{ animation: "slide_from_right" }}
      />
      <LibraryStack.Screen
        name="Albums"
        component={AlbumScreen}
        options={{ animation: "slide_from_right" }}
      />
      <LibraryStack.Screen
        name="AlbumDetails"
        component={AlbumDetailsScreen}
        options={{ animation: "slide_from_right" }}
      />
      <LibraryStack.Screen
        name="Playlists"
        component={PlaylistsScreen}
        options={{ animation: "slide_from_right" }}
      />
      <LibraryStack.Screen
        name="PlaylistDetails"
        component={PlaylistDetailsScreen}
        options={{ animation: "slide_from_right" }}
      />
      <LibraryStack.Screen
        name="FavouriteSongs"
        component={FavouriteSongsScreen}
        options={{ animation: "slide_from_right" }}
      />
      <LibraryStack.Screen
        name="MusicVideos"
        component={MusicVideosScreen}
        options={{ animation: "slide_from_right" }}
      />
      <LibraryStack.Screen
        name="Artists"
        component={ArtistsScreen}
        options={{ animation: "slide_from_right" }}
      />
      <LibraryStack.Screen
        name="ArtistDetails"
        component={ArtistDetailsScreen}
        options={{ animation: "slide_from_right" }}
      />
      <LibraryStack.Screen
        name="YourEssentials"
        component={YourEssentialsScreen}
        options={{ animation: "slide_from_right" }}
      />
    </LibraryStack.Navigator>
  );
}

// ---------------------------------------------------------------------------
// Tab bar colours
// ---------------------------------------------------------------------------
function useTabBarColors() {
  const theme = useTheme();
  const isDark = theme.mode === "dark";

  return {
    theme,
    isDark,
    PILL_BG: isDark ? "rgba(131, 17, 17, 0.1)" : "rgba(0,0,0,0.06)",
  };
}

// ---------------------------------------------------------------------------
// Ripple + tab button
// ---------------------------------------------------------------------------
const FIRST_RIPPLE_COLOR = "#7C797A";
const NORMAL_RIPPLE_COLOR = "#FF2D55";
const RIPPLE_DURATION = 550;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type TabButtonProps = {
  item: (typeof TAB_ITEMS)[number];
  isActive: boolean;
  color: string;
  rippleColor: string;
  onSelect: () => void;
  onPress: () => void;
};

function TabButton({
  item,
  isActive,
  color,
  rippleColor,
  onSelect,
  onPress,
}: TabButtonProps) {
  const progress = useSharedValue(1);
  const animatedRippleColor = useSharedValue<string>(rippleColor);
  const s = item.style;

  const rippleStyle = useAnimatedStyle(
    (): ViewStyle => ({
      backgroundColor: animatedRippleColor.value,
      opacity: interpolate(progress.value, [0, 1], [0.45, 0]),
      transform: [{ scale: interpolate(progress.value, [0, 1], [0.5, 1]) }],
    }),
  );

  const handlePress = () => {
    // 1) Navigate IMMEDIATELY (no setTimeout delay anymore)
    onSelect();
    onPress();

    // 2) Ripple runs on the UI thread alongside navigation
    animatedRippleColor.value = rippleColor;
    progress.value = 0;
    progress.value = withTiming(1, {
      duration: RIPPLE_DURATION,
      easing: Easing.out(Easing.cubic),
    });
  };

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ selected: isActive }}
      accessibilityLabel={item.label}
      onPress={handlePress}
      style={[
        styles.item,
        {
          gap: s.gap,
          paddingTop: s.paddingTop,
          paddingBottom: s.paddingBottom,
        },
      ]}
    >
      <View pointerEvents="none" style={styles.effectLayer}>
        <Animated.View
          pointerEvents="none"
          style={[styles.ripple, { backgroundColor: rippleColor }, rippleStyle]}
        />
      </View>

      <View
        style={[styles.iconWrap, { marginBottom: s.iconMarginBottom ?? 0 }]}
      >
        {item.icon(color, s.size)}
      </View>

      <Text
        style={[
          styles.label,
          {
            color,
            fontSize: s.labelSize,
            marginTop: s.marginTop,
            marginBottom: s.labelMarginBottom ?? 0,
          },
        ]}
      >
        {item.label}
      </Text>
    </AnimatedPressable>
  );
}

// ---------------------------------------------------------------------------
// Glass tab bar
// ---------------------------------------------------------------------------
type GlassTabBarProps = {
  activeIndex: number;
  hidden: boolean;
  onPress: (name: NavItemName, tabIndex: number) => void;
  blurTarget?: React.RefObject<any>;
};

function GlassTabBar({
  activeIndex,
  hidden,
  onPress,
  blurTarget,
}: GlassTabBarProps) {
  const { theme, isDark } = useTabBarColors();
  const insets = useSafeAreaInsets();
  const bottomOffset = insets.bottom + getNavbarBottomMargin();
  const navbarHeight = getNavbarHeight();

  const glass = theme.glass;
  const distortion = clamp(glass.distortionStrength, 0, 100);
  const frostBlur = clamp(glass.frostBlur, 0, 30);
  const gray = Math.round(clamp(glass.tintColor, 0, 255));
  const tintOpacity = clamp(glass.tintOpacity, 0, 1);
  const shadowSpread = 0;
  const shadowBlur = 30;

  const borderColor = isDark
    ? `rgba(255,255,255,${0.08 + (distortion / 100) * 0.3})`
    : `rgba(0,0,0,${0.06 + (distortion / 100) * 0.12})`;

  const shadowColor = isDark ? "rgba(0,0,0,0.35)" : "rgba(0,0,0,0.18)";

  // Highlight the tapped tab instantly, before the navigator reports back
  const [pendingIndex, setPendingIndex] = useState<number | null>(null);
  useEffect(() => {
    setPendingIndex(null);
  }, [activeIndex]);
  const shownIndex = pendingIndex ?? activeIndex;

  const wrapStyle = useAnimatedStyle(() => {
    const playerProgress = playerExpansionShared.value;

    const playerShift = interpolate(
      playerProgress,
      [0, 0.2],
      [0, navbarHeight + bottomOffset + 8],
      Extrapolation.CLAMP,
    );

    return {
      transform: [{ translateY: playerShift }],
    };
  });

  if (hidden) return null;

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.barRow,
        wrapStyle,
        {
          bottom: bottomOffset,
          borderColor,
          boxShadow: [
            {
              offsetX: 0,
              offsetY: -8,
              blurRadius: shadowBlur,
              spreadDistance: shadowSpread,
              color: shadowColor,
            },
          ],
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: -8 },
          shadowOpacity: isDark ? 0.28 : 0.18,
          shadowRadius: 18,
          elevation: 18,
        },
      ]}
    >
      <View pointerEvents="none" style={styles.glassLayer}>
        {frostBlur > 0 && (
          <BlurView
            intensity={(frostBlur / 30) * 100}
            tint={glass.blurTint}
            {...({
              blurMethod: "dimezisBlurView",
              blurTarget,
            } as any)}
            style={StyleSheet.absoluteFill}
          />
        )}
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: `rgba(${gray},${gray},${gray},${tintOpacity})` },
          ]}
        />
      </View>

      <View style={styles.tabsLayer}>
        {TAB_ITEMS.map((item) => {
          const isActive = item.tabIndex === shownIndex;
          const contentColor = isActive
            ? theme.primary
            : isDark
              ? "#FFFFFF"
              : "#000000";
          return (
            <TabButton
              key={item.name}
              item={item}
              isActive={isActive}
              color={contentColor}
              rippleColor={isActive ? NORMAL_RIPPLE_COLOR : FIRST_RIPPLE_COLOR}
              onSelect={() => setPendingIndex(item.tabIndex)}
              onPress={() => onPress(item.name, item.tabIndex)}
            />
          );
        })}
      </View>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// Tabs (screen layer + MiniPlayer + tab bar)
// ---------------------------------------------------------------------------
function Tabs() {
  const theme = useTheme();

  const tabNavigationRef = useRef<any>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const tabBarPropsRef = useRef<any>(null);

  const blurTargetRef = useRef<any>(null);
  const TargetView: React.ComponentType<any> = BlurTargetView ?? View;

  const currentRoute = useNavigationState((state) => {
    const route = state.routes[state.index];
    return route?.name;
  });

  const handlePress = (name: NavItemName, tabIndex: number) => {
    const navigation = tabNavigationRef.current;
    if (!navigation) return;

    // Tapping the tab you are ALREADY on → go back to that tab's first screen.
    //
    // ⚠️ Do NOT use navigation.navigate(name, { screen: "LibraryMain" }) here.
    // In React Navigation 7, navigate() PUSHES a new screen when the target
    // is not the focused one. Inside Library > Albums that pushed a SECOND
    // "LibraryMain" on top of Albums (stack = [Library, Albums, Library]),
    // so the new Library page was at stack index 2 and showed a back arrow.
    // popToTop() removes the extra screens instead — same as a native tab bar.
    if (tabIndex === activeIndex) {
      const tabState = navigation.getState?.();
      const tabRoute = tabState?.routes?.find((r: any) => r.name === name);
      const stackState = tabRoute?.state;

      if (stackState?.key && (stackState.index ?? 0) > 0) {
        navigation.dispatch({
          ...StackActions.popToTop(),
          target: stackState.key,
        });
      } else {
        // Already on the tab's first screen → scroll to top
        const tb = tabBarPropsRef.current;
        const route = tb?.state?.routes?.find((r: any) => r.name === name);
        if (route) {
          tb.navigation.emit({
            type: "tabPress",
            target: route.key,
            canPreventDefault: true,
          });
        }
      }
      return;
    }

    navigation.navigate(name);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <TargetView ref={blurTargetRef} style={{ flex: 1 }} collapsable={false}>
        <Tab.Navigator
          id="MainTabs"
          tabBar={(props) => {
            tabBarPropsRef.current = props;
            return null;
          }}
          screenListeners={({ navigation }) => {
            tabNavigationRef.current = navigation;
            return {
              state: (e: any) => {
                const index = e?.data?.state?.index;
                if (typeof index === "number") setActiveIndex(index);
              },
            };
          }}
          screenOptions={{
            headerShown: false,
            animation: "none",
            lazy: false,
            // Stop hidden tabs from re-rendering -> faster tab switches
            freezeOnBlur: true,
          }}
        >
          <Tab.Screen name="Home" component={HomeStackNavigator} />
          <Tab.Screen name="New" component={NewStackNavigator} />
          <Tab.Screen name="Radio" component={RadioStackNavigator} />
          <Tab.Screen name="Library" component={LibraryStackNavigator} />
          <Tab.Screen name="Search" component={SearchStackNavigator} />
        </Tab.Navigator>
      </TargetView>

      <MiniPlayer blurTargetRef={blurTargetRef} />
      <VideoPlayerHost />

      <GlassTabBar
        activeIndex={activeIndex}
        hidden={currentRoute === "MusicPlayer"}
        onPress={handlePress}
        blurTarget={blurTargetRef}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Root navigator
// ---------------------------------------------------------------------------
export default function RootNavigator() {
  const theme = useTheme();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    ScreenOrientation.lockAsync(
      ScreenOrientation.OrientationLock.PORTRAIT_UP,
    ).catch(() => { });
  }, []);

  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync().catch(console.warn);
    }
  }, [ready]);

  const hydrateSettings = useSettingsStore((s) => s.hydrate);
  const hydrateFavorites = useMediaStore((s) => s.hydrateFavorites);

  useEffect(() => {
    let mounted = true;
    async function initialize() {
      try {
        // 1. Hydrate settings and favorites
        await hydrateSettings();
        await hydrateFavorites();

        // 2. Refresh remote music catalog from API
        await Promise.all([refreshRemoteAlbums(), refreshMusicVideos()]);

        // let the UI thread breathe before the heavy merge
        await yieldToUI();

        // 3. Get existing media store songs
        const mediaStore = useMediaStore.getState();
        const existing: any[] = mediaStore.songs ?? [];

        // 4. Get all remote songs
        const remoteSongs = REMOTE_ALBUMS.flatMap((album) => album.songs);

        // 5. Create remote song lookup
        const remoteById = new Map(
          remoteSongs.map((song) => [String(song.id), song]),
        );

        // 6. Update existing songs without losing favorites
        const updatedExisting = existing.map((song) => {
          const remoteSong = remoteById.get(String(song.id));

          if (!remoteSong) {
            return song;
          }

          return {
            ...song,
            ...remoteSong,
            isFavorite: song.isFavorite ?? remoteSong.isFavorite ?? false,
          };
        });

        // 7. Find newly added remote songs
        const existingIds = new Set(existing.map((song) => String(song.id)));

        const newSongs = remoteSongs.filter(
          (song) => !existingIds.has(String(song.id)),
        );

        // 8. Save updated + new songs
        useMediaStore.setState({
          songs: [...updatedExisting, ...newSongs],
        } as any);

        console.log(
          `[RootNavigator] Synced ${remoteSongs.length} remote songs`,
        );

        console.log(`[RootNavigator] Added ${newSongs.length} new songs`);
      } catch (error) {
        console.error("[RootNavigator] Initialization failed:", error);
      } finally {
        if (mounted) {
          setReady(true);
        }
      }
    }

    void initialize();

    return () => {
      mounted = false;
    };
  }, [hydrateSettings, hydrateFavorites]);

  // ── DEEP-LINK HANDLER ──
  useEffect(() => {
    // Wait until settings and remote catalogs are initialized.
    if (!ready) return;

    let mounted = true;

    const handleDeepLink = (url: string | null) => {
      if (!url || !mounted) return;

      // Extract video ID from:
      // /in/music-video/:slug/:id
      // /in/video/:id
      // /video/:id
      // localmedia://video/:id
      const musicVideoMatch = url.match(
        /\/in\/music-video\/([^/?#]+)\/([^/?#]+)/i,
      );

      const legacyVideoMatch = url.match(
        /(?:localmedia:\/\/video\/|\/in\/video\/|\/video\/)([^/?#]+)/i,
      );

      const videoIdRaw = musicVideoMatch?.[2] ?? legacyVideoMatch?.[1];

      if (videoIdRaw) {
        if (!navigationRef.isReady()) {
          setTimeout(() => {
            if (mounted) handleDeepLink(url);
          }, 500);
          return;
        }

        let videoId = videoIdRaw;

        try {
          videoId = decodeURIComponent(videoId);
        } catch { }

        const index = MUSIC_VIDEOS.findIndex(
          (video) =>
            String(video.addedAt) === videoId || String(video.id) === videoId,
        );

        if (index >= 0) {
          const videoStore = useVideoStore.getState();
          videoStore.playQueue(MUSIC_VIDEOS, index);
          videoStore.setExpanded(true);
        } else {
          console.warn("[DeepLink] Music video not found:", videoId);
        }

        return;
      }

      // Song / Album links
      const match = url.match(
        /(?:music-rushi\.vercel\.app\/in\/|musicrushi:\/\/)(song|album)\/([^/?#]+)\/([^/?#]+)/i,
      );

      if (!match) return;

      const kind = match[1].toLowerCase();
      const slug = match[2];

      let id = match[3];

      try {
        id = decodeURIComponent(id);
      } catch { }

      if (!navigationRef.isReady()) {
        setTimeout(() => {
          if (mounted) handleDeepLink(url);
        }, 500);
        return;
      }

      const go = (screen: string, params?: any) => {
        navigationRef.dispatch(
          CommonActions.navigate({
            name: "Tabs",
            params: {
              screen: "Library",
              params: {
                screen,
                params,
              },
            },
          }),
        );
      };

      // Album
      if (kind === "album") {
        const album = findAlbumByNumericId(id) ?? findAlbumById(id);

        if (album) {
          go("AlbumDetails", {
            albumName: album.name,
            songIds: album.songs.map((song: any) => song.id),
            artwork: album.artwork,
          });
          return;
        }

        // Local album fallback
        const songs = useMediaStore.getState().songs;
        const wanted = slug.replace(/-/g, " ").toLowerCase();

        const localSongs = songs.filter((song) =>
          String(song.album || "")
            .toLowerCase()
            .includes(wanted),
        );

        if (localSongs.length) {
          go("AlbumDetails", {
            albumName: localSongs[0].album || wanted,
            songIds: localSongs.map((song: any) => song.id),
            artwork: (localSongs[0] as any).artwork,
          });
        }

        return;
      }

      // Song
      if (kind === "song") {
        const remote = findSongByNumericId(id) ?? findSongById(id);

        if (remote) {
          const album = findAlbumForSong(remote);

          if (album) {
            go("AlbumDetails", {
              albumName: album.name,
              songIds: album.songs.map((song: any) => song.id),
              artwork: album.artwork,
              selectedSongId: String(remote.id),
              selectedSongNumericId: String(remote.numericId ?? id),
            });
          }

          return;
        }

        // Local song fallback
        const songs = useMediaStore.getState().songs;
        const local = songs.find((song) => String(song.id) === id);

        if (local) {
          const albumKey = local.album || "Untitled Album";

          go("AlbumDetails", {
            albumName: albumKey,
            songIds: songs
              .filter((song) => (song.album || "Untitled Album") === albumKey)
              .map((song) => song.id),
            artwork: (local as any).artwork,
            selectedSongId: String(local.id),
            selectedSongNumericId: String(local.id),
          });
        }
      }
    };

    Linking.getInitialURL()
      .then((url) => {
        if (mounted) handleDeepLink(url);
      })
      .catch((error) => {
        console.warn("[DeepLink] Initial URL error:", error);
      });

    const subscription = Linking.addEventListener("url", ({ url }) =>
      handleDeepLink(url),
    );

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [ready]);

  const navTheme =
    theme.mode === "dark"
      ? {
        ...DarkTheme,
        colors: {
          ...DarkTheme.colors,
          background: theme.background,
          card: theme.surface,
          text: theme.text,
          primary: theme.primary,
          border: theme.border,
          notification: theme.primary,
        },
      }
      : {
        ...DefaultTheme,
        colors: {
          ...DefaultTheme.colors,
          background: theme.background,
          card: theme.surface,
          text: theme.text,
          primary: theme.primary,
          border: theme.border,
          notification: theme.primary,
        },
      };
  return (
    <NavigationContainer
      ref={navigationRef}
      theme={navTheme}
      onReady={() => {
        navigationIntegration.registerNavigationContainer(navigationRef);
      }}
    >
      <Stack.Navigator id="RootStack" screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Tabs" component={Tabs} />
        <Stack.Screen
          name="MusicPlayer"
          component={FullscreenPlayer}
          options={{
            presentation: "card",
            animation: "fade",
            gestureEnabled: true,
          }}
        />
        <Stack.Screen
          name="Settings"
          component={SettingsScreen}
          options={{
            presentation: "card",
            animation: "slide_from_right",
            gestureEnabled: true,
          }}
        />
        <Stack.Screen
          name="Queue"
          component={QueueScreen}
          options={{
            presentation: "card",
            animation: "slide_from_right",
            gestureEnabled: true,
          }}
        />
        <Stack.Screen
          name="Account"
          component={AccountScreen}
          options={{
            presentation: "card",
            animation: "slide_from_right",
            gestureEnabled: true,
          }}
        />
        <Stack.Screen
          name="YourEssentials"
          component={YourEssentialsScreen}
          options={{
            presentation: "card",
            animation: "slide_from_right",
            gestureEnabled: true,
          }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------
const styles = StyleSheet.create({
  barRow: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 0,
    height: 58,
    borderRadius: 90,
    overflow: "hidden",
    borderWidth: 0.7,
  },
  glassLayer: {
    ...StyleSheet.absoluteFill,
    borderRadius: 28,
    overflow: "hidden",
  },
  // styles in navigation.tsx
  tabsLayer: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",   // ← spreads 5 tabs evenly
  },
  item: {
    // flex: 1,   ❌ removed
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 15,       // 👈 keeps "Library" and "Search" from colliding
  },
  iconWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontFamily: APP_FONT_FAMILY,
    fontWeight: "600",
    letterSpacing: 0.1,
  },
  effectLayer: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    // no overflow: "hidden" here, so the circle isn't cropped by the tab
  },
  ripple: {
    width: 70,
    height: 70,
    borderRadius: 900,   // half of the size = perfect circle
  },
});