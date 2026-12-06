// src/components/layout/Header.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Pressable,
  Animated,
  Easing,
  Image,
  ScrollView,
} from "react-native";
import {
  useNavigation,
  NavigationRouteContext,
} from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import * as ExpoBlur from "expo-blur";
import { useTheme } from "../core/hooks/useTheme";
import { showToast } from "../core/utils/toast";
import { APP_FONT_FAMILY } from "../core/utils/globalFont";
import { MenuIcon, PinSongIcon } from "../icons/Icons";

const DEFAULT_FONT = APP_FONT_FAMILY;
const PLUS_ICON = require("../../assets/icons/createplaylisticona.png");

const POPUP_WIDTH = 110; // Settings / Account only
const POPUP_WIDTH_WIDE = 165; // when Edit Pins / Edit Categories are shown

const OPEN_MS = 160;
const CLOSE_MS = 120;

const DEFAULT_COLORS = {
  background: "#000000",
  text: "#ffffff",
  textSecondary: "#98989e",
  primary: "#f92c47",
  surface: "#121216",
  border: "#22222a",
  popupColour: "#1c1c1e",
  isDark: true,
};

const MoreIcon = ({
  size = 22,
  color = "#000",
}: {
  size?: number;
  color?: string;
}) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      fill={color}
      d="M12 3C10.9 3 10 3.9 10 5C10 6.1 10.9 7 12 7C13.1 7 14 6.1 14 5C14 3.9 13.1 3 12 3ZM12 17C10.9 17 10 17.9 10 19C10 20.1 10.9 21 12 21C13.1 21 14 20.1 14 19C14 17.9 13.1 17 12 17ZM12 10C10.9 10 10 10.9 10 12C10 13.1 10.9 14 12 14C13.1 14 14 13.1 14 12C14 10.9 13.1 10 12 10Z"
    />
  </Svg>
);

const ArrowLeftIcon = ({
  size = 24,
  color = "#000",
}: {
  size?: number;
  color?: string;
}) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M19 12H5M12 19l-7-7 7-7"
    />
  </Svg>
);

type HeaderProps = {
  title?: string;
  scrollY: Animated.Value;
  onPlusPress?: () => void;
  fontFamily?: string;
  onEditPins?: () => void;
  onEditCategories?: () => void;
  isEditing?: boolean;
  onDonePress?: () => void;
  hasPins?: boolean;
  onBackPress?: () => void;
  showBack?: boolean;
  titleStyle?: any;
};

export default function Header({
  title = "Home",
  scrollY,
  onPlusPress,
  fontFamily = DEFAULT_FONT,
  onEditPins,
  onEditCategories,
  isEditing = false,
  onDonePress,
  hasPins = false,
  onBackPress,
  showBack,
  titleStyle,
}: HeaderProps) {
  const nav = useNavigation<any>();
  const route = React.useContext(NavigationRouteContext);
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
  const COLORS = { ...DEFAULT_COLORS, ...base };

  const isDark = !!COLORS.isDark;
  const solidIcons = COLORS.mode ? COLORS.mode === "dark" : isDark;
  const iconBg = solidIcons ? (
    <View pointerEvents="none" style={styles.iconBg} />
  ) : null;

  const [navState, setNavState] = useState<any>(() => nav.getState?.());

  useEffect(() => {
    const unsub = nav.addListener?.("state", () => {
      setNavState(nav.getState?.());
    });
    return unsub;
  }, [nav]);

  const routeKey = route?.key;

  const showBackButton = useMemo(() => {
    if (showBack !== undefined) return showBack;
    if (onBackPress) return true;

    const routes: any[] = navState?.routes ?? [];
    const myIndex = routeKey
      ? routes.findIndex((r) => r.key === routeKey)
      : (navState?.index ?? 0);

    return myIndex > 0;
  }, [showBack, onBackPress, navState, routeKey]);

  const backHandled = useRef(false);

  const handleBack = () => {
    if (backHandled.current) return;
    backHandled.current = true;
    if (onBackPress) {
      onBackPress();
    } else if (nav.canGoBack()) {
      nav.goBack();
    }
    setTimeout(() => {
      backHandled.current = false;
    }, 500);
  };

  const headerTitleOpacity = scrollY.interpolate({
    inputRange: [0, 30],
    outputRange: [1, 0],
    extrapolate: "clamp",
  });

  const headerTitleTranslateY = scrollY.interpolate({
    inputRange: [0, 30],
    outputRange: [0, -10],
    extrapolate: "clamp",
  });

  const [showMenu, setShowMenu] = useState(false);
  const dropdownScale = useRef(new Animated.Value(0.92)).current;
  const dropdownOpacity = useRef(new Animated.Value(0)).current;
  const menuClosing = useRef(false);

  const hasEditPins = typeof onEditPins === "function" && hasPins;
  const hasEditCategories = typeof onEditCategories === "function";
  const hasOptionsSection = (hasEditPins || hasEditCategories) && !isEditing;
  const popupWidth = hasOptionsSection ? POPUP_WIDTH_WIDE : POPUP_WIDTH;

  const openMenu = useCallback(() => {
    menuClosing.current = false;
    dropdownScale.setValue(0.92);
    dropdownOpacity.setValue(0);
    setShowMenu(true);
  }, [dropdownScale, dropdownOpacity]);

  // Runs once the Modal is on screen. Timing only, so there is no bounce.
  const playOpenAnimation = useCallback(() => {
    Animated.parallel([
      Animated.timing(dropdownScale, {
        toValue: 1,
        duration: OPEN_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(dropdownOpacity, {
        toValue: 1,
        duration: OPEN_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [dropdownScale, dropdownOpacity]);

  const closeMenu = useCallback(
    (after?: () => void) => {
      if (menuClosing.current) return;
      menuClosing.current = true;
      Animated.parallel([
        Animated.timing(dropdownScale, {
          toValue: 0.92,
          duration: CLOSE_MS,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(dropdownOpacity, {
          toValue: 0,
          duration: CLOSE_MS,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(() => {
        menuClosing.current = false;
        setShowMenu(false);
        after?.();
      });
    },
    [dropdownScale, dropdownOpacity],
  );

  const navigateTo = useCallback(
    (name: string): boolean => {
      let n: any = nav;
      while (n) {
        const names: string[] | undefined = n.getState?.()?.routeNames;
        if (names && names.includes(name)) {
          n.navigate(name);
          return true;
        }
        n = n.getParent?.();
      }
      showToast(`"${name}" screen is not registered in the navigator`);
      return false;
    },
    [nav],
  );

  const runOrNavigate = useCallback(
    (handler: (() => void) | undefined, screenName: string) => {
      closeMenu(() => {
        if (handler) {
          handler();
          return;
        }
        navigateTo(screenName);
      });
    },
    [closeMenu, navigateTo],
  );

  const dropdownBorder = isDark
    ? "rgba(255,255,255,0.25)"
    : "rgba(0,0,0,0.18)";

  const iconBorder = isDark
    ? "rgba(255,255,255,0.25)"
    : "rgba(0,0,0,0.15)";


  const iconBgColor = isDark
    ? "rgba(255,255,255,0.18)"
    : "rgba(0,0,0,0.08)";



  const dropdownShadow = isDark
    ? { color: "#000", opacity: 0.35, radius: 16, elevation: 0 }
    : { color: "#000", opacity: 0.12, radius: 12, elevation: 0 };

  const menuTextColor = isDark ? "#ffffff" : "#000000";

  const renderMenuItems = (textColor: string) => (
    <ScrollView
      style={{ maxHeight: 400 }}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <Pressable
        onPress={(e) => e.stopPropagation()}
        style={{ paddingVertical: 6 }}
      >
        {hasOptionsSection && (
          <>
            {hasEditPins && !isEditing && (
              <TouchableOpacity
                style={[styles.dropdownRow, styles.dropdownRowWithIcon]}
                activeOpacity={0.7}
                onPress={() => runOrNavigate(onEditPins, "EditPins")}
              >
                <PinSongIcon size={25} color={textColor} />
                <Text
                  style={[
                    styles.dropdownLabel,
                    styles.dropdownLabelWithIcon,
                    { color: textColor },
                  ]}
                >
                  Edit Pins
                </Text>
              </TouchableOpacity>
            )}

            {hasEditCategories && !isEditing && (
              <TouchableOpacity
                style={[styles.dropdownRow, styles.dropdownRowWithIcon]}
                activeOpacity={0.7}
                onPress={() => runOrNavigate(onEditCategories, "EditCategories")}
              >
                <MenuIcon size={21} color={textColor} />
                <Text
                  style={[
                    styles.dropdownLabel,
                    styles.dropdownLabelWithIcon,
                    { color: textColor },
                  ]}
                >
                  Edit Categories
                </Text>
              </TouchableOpacity>
            )}
            <View
              style={[styles.divider, { backgroundColor: iconBgColor, }]}
            />
          </>
        )}

        <TouchableOpacity
          style={styles.dropdownRow}
          activeOpacity={0.7}
          onPress={() => closeMenu(() => navigateTo("Settings"))}
        >
          <Text style={[styles.dropdownLabel, { color: textColor }]}>
            Settings
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.dropdownRow}
          activeOpacity={0.7}
          onPress={() => closeMenu(() => navigateTo("Account"))}
        >
          <Text style={[styles.dropdownLabel, { color: textColor }]}>
            Account
          </Text>
        </TouchableOpacity>
      </Pressable>
    </ScrollView>
  );

  const renderPopupCard = () => (
    <View
      style={{
        flex: 1,
        borderRadius: 12,
        overflow: "hidden",
        backgroundColor: isDark
          ? "rgba(28, 28, 30, 0.98)"
          : "rgba(250, 250, 250, 0.99)",
      }}
    >
      {renderMenuItems(menuTextColor)}
    </View>
  );

  return (
    <>
      <View style={styles.headerWrapper} pointerEvents="box-none">
        <View style={[styles.header, { marginTop: insets.top + 10 }]}>
          <View style={styles.headerLeft}>
            {showBackButton && (
              <TouchableOpacity
                onPress={handleBack}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={styles.backButton}
                activeOpacity={0.7}
              >
                <ArrowLeftIcon size={24} color={COLORS.text} />
              </TouchableOpacity>
            )}

            <Animated.Text
              style={[
                styles.headerTitle,
                {
                  color: COLORS.text,
                  fontFamily,
                  opacity: headerTitleOpacity,
                  transform: [{ translateY: headerTitleTranslateY }],
                },
                titleStyle,
              ]}
              numberOfLines={1}
            >
              {title}
            </Animated.Text>
          </View>

          <View style={styles.headerRight}>
            {isEditing && onDonePress ? (
              <TouchableOpacity
                onPress={onDonePress}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={{ marginRight: 8 }}
                activeOpacity={0.7}
              >
                <Text
                  style={{
                    color: COLORS.primary,
                    fontSize: 16,
                    fontWeight: "600",
                    fontFamily,
                  }}
                >
                  Done
                </Text>
              </TouchableOpacity>
            ) : null}

            {onPlusPress ? (
              <View
                style={{
                  width: 40,
                  height: 40,
                  marginLeft: 8,
                  borderRadius: 20,
                  overflow: "hidden",
                  borderWidth: 1,
                  borderColor: iconBorder,
                  backgroundColor: isDark
                    ? "rgba(255,255,255,0.12)"
                    : "rgba(0,0,0,0.08)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {iconBg}
                <TouchableOpacity
                  onPress={onPlusPress}
                  style={{
                    width: "100%",
                    height: "100%",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  activeOpacity={0.7}
                >
                  <Image
                    source={PLUS_ICON}
                    style={[styles.plusIconImage, { tintColor: COLORS.text }]}
                    resizeMode="contain"
                    fadeDuration={0}
                  />
                </TouchableOpacity>
              </View>
            ) : null}

            <View
              style={{
                width: 40,
                height: 40,
                marginLeft: 8,
                borderRadius: 20,
                overflow: "hidden",
                borderWidth: 0.8,
                borderColor: iconBorder,
                backgroundColor: isDark
                  ? "rgba(255,255,255,0.12)"
                  : "rgba(0,0,0,0.08)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {iconBg}
              <TouchableOpacity
                onPress={openMenu}
                style={{
                  width: "100%",
                  height: "100%",
                  alignItems: "center",
                  justifyContent: "center",
                }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                activeOpacity={0.7}
              >
                <MoreIcon size={22} color={COLORS.text} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>

      <Modal
        visible={showMenu}
        transparent
        animationType="none"
        statusBarTranslucent
        onShow={playOpenAnimation}
        onRequestClose={() => closeMenu()}
      >
        <Pressable style={styles.dropdownBackdrop} onPress={() => closeMenu()}>
          <Animated.View
            style={[
              styles.dropdownCard,
              {
                top: insets.top + 65,
                right: 30,
                width: popupWidth,
                borderColor: dropdownBorder,
                opacity: dropdownOpacity,
                transform: [{ scale: dropdownScale }],
                transformOrigin: "top right",
                shadowColor: dropdownShadow.color,
                shadowOpacity: dropdownShadow.opacity,
                shadowRadius: dropdownShadow.radius,
                elevation: dropdownShadow.elevation,
              } as any,
            ]}
          >
            <Pressable onPress={(e) => e.stopPropagation()} style={{ flex: 1 }}>
              {renderPopupCard()}
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  headerWrapper: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    backgroundColor: "transparent",
    shadowColor: "transparent",
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
  header: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    marginBottom: 0,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  backButton: {
    marginRight: 16,
  },
  headerTitle: {
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
  },
  iconBg: {
    ...StyleSheet.absoluteFill,
    borderRadius: 20,
    backgroundColor: "#1a1a1a",
  },
  plusIconImage: {
    width: 21,
    height: 21,
  },
  dropdownBackdrop: {
    flex: 1,
    backgroundColor: "transparent",
    elevation: 1,
  },
  dropdownCard: {
    position: "absolute",
    borderRadius: 23,
    borderWidth: 1,   // was StyleSheet.hairlineWidth
    shadowOffset: { width: 0, height: 8 },
    overflow: "hidden",
  },
  dropdownRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  dropdownRowWithIcon: {
    flexDirection: "row",
    alignItems: "center",
  },
  dropdownLabel: {
    fontSize: 15,
    fontWeight: "500",
  },
  dropdownLabelWithIcon: {
    marginLeft: 10,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 6,
    marginHorizontal: 12,
  },
});