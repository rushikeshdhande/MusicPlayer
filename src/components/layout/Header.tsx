// src/components/layout/Header.tsx
// App page header: [back] Title ........ [Done] [+] [⋮ menu]
// The ⋮ popup, glass buttons and theme handling now come from ./common.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Animated } from "react-native";
import { useNavigation, NavigationRouteContext } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useThemeColors } from "../../hooks/useThemeColors";
import { APP_FONT_FAMILY } from "../../utils/globalFont";
import { ArrowLeftIcon, MenuIcon, MoreVerticalIcon, PinSongIcon } from "../icons/Icons";
import { DropdownMenu, GlassIconButton } from "../common";
import type { DropdownEntry } from "../common";

const PLUS_ICON = require("../../../assets/icons/create-playlist.webp");

const POPUP_WIDTH = 110; // Settings / Account only
const POPUP_WIDTH_WIDE = 165; // when Edit Pins / Edit Categories are shown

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
  fontFamily = APP_FONT_FAMILY,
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
  const { colors: COLORS, isDark } = useThemeColors();
  const solidIcons = COLORS.mode ? COLORS.mode === "dark" : isDark;

  // ── back button visibility ────────────────────────────────────────
  const [navState, setNavState] = useState<any>(() => nav.getState?.());
  useEffect(() => {
    const unsub = nav.addListener?.("state", () => setNavState(nav.getState?.()));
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
    if (onBackPress) onBackPress();
    else if (nav.canGoBack()) nav.goBack();
    setTimeout(() => {
      backHandled.current = false;
    }, 500);
  };

  const titleOpacity = scrollY.interpolate({
    inputRange: [0, 30],
    outputRange: [1, 0],
    extrapolate: "clamp",
  });
  const titleTranslateY = scrollY.interpolate({
    inputRange: [0, 30],
    outputRange: [0, -10],
    extrapolate: "clamp",
  });

  // ── ⋮ menu content ────────────────────────────────────────────────
  const hasEditPins = typeof onEditPins === "function" && hasPins;
  const hasEditCategories = typeof onEditCategories === "function";
  const hasOptionsSection = (hasEditPins || hasEditCategories) && !isEditing;

  const menuItems = useMemo<DropdownEntry[]>(() => {
    if (!hasOptionsSection) return [];
    return [
      {
        key: "edit-pins",
        label: "Edit Pins",
        hidden: !hasEditPins,
        onPress: onEditPins,
        screenName: "EditPins",
        renderIcon: (c) => <PinSongIcon size={25} color={c} />,
      },
      {
        key: "edit-categories",
        label: "Edit Categories",
        hidden: !hasEditCategories,
        onPress: onEditCategories,
        screenName: "EditCategories",
        renderIcon: (c) => <MenuIcon size={21} color={c} />,
      },
    ];
  }, [hasOptionsSection, hasEditPins, hasEditCategories, onEditPins, onEditCategories]);

  return (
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
                opacity: titleOpacity,
                transform: [{ translateY: titleTranslateY }],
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
              <Text style={{ color: COLORS.primary, fontSize: 16, fontWeight: "600", fontFamily }}>
                Done
              </Text>
            </TouchableOpacity>
          ) : null}

          {onPlusPress ? (
            <View style={styles.btnGap}>
              <GlassIconButton
                size={40}
                borderWidth={1}
                solid={solidIcons}
                icon={PLUS_ICON}
                iconSize={21}
                onPress={onPlusPress}
              />
            </View>
          ) : null}

          <View style={styles.btnGap}>
            <DropdownMenu
              items={menuItems}
              showDefaultMenu
              top={65}
              right={30}
              width={hasOptionsSection ? POPUP_WIDTH_WIDE : POPUP_WIDTH}
              renderTrigger={(open) => (
                <GlassIconButton size={40} solid={solidIcons} onPress={open}>
                  <MoreVerticalIcon size={22} color={COLORS.text} />
                </GlassIconButton>
              )}
            />
          </View>
        </View>
      </View>
    </View>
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
    elevation: 0,
  },
  header: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", flex: 1 },
  backButton: { marginRight: 16 },
  headerTitle: { fontSize: 30, fontWeight: "800", letterSpacing: -0.5 },
  headerRight: { flexDirection: "row", alignItems: "center" },
  btnGap: { marginLeft: 8 },
});
