// src/components/layout/LibraryPageHeaders.tsx
// src/components/layout/LibraryPageHeaders.tsx
import React, { useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
} from "react-native";

import { useThemeColors } from "../../hooks/useThemeColors";
import { APP_FONT_FAMILY } from "../../utils/globalFont";
import { MoreVerticalIcon } from "../icons/Icons";
import { DropdownMenu, GlassIconButton } from "../common";
import type { DropdownItem } from "../common";

const BACK_ICON = require("../../../assets/icons/back.png");
const FONT = APP_FONT_FAMILY || "sans-serif";

const GLASS_BTN_SIZE = 38;

// ── Types ────────────────────────────────────────────────────────────
type HeaderAction = {
  key?: string;
  icon?: any;
  isText?: boolean;
  text?: string;
  iconStyle?: any;
  onPress: () => void;
};

type Props = {
  colors?: any;
  topInset?: number;
  showBack?: boolean;
  onBack?: () => void;
  actions?: HeaderAction[];
  title: string;
  showSearch?: boolean;
  searchValue?: string;
  onSearchChange?: (text: string) => void;
  searchPlaceholder?: string;
  transparent?: boolean;
  menuItems?: DropdownItem[];
  showDefaultMenu?: boolean;
};

// ── Glass Icon Button (kept as a named export for existing importers) ─
export const GlassIconBtn = ({ icon, onPress, isText, text, iconStyle, colors }: any) => (
  <GlassIconButton
    colors={colors}
    size={GLASS_BTN_SIZE}
    borderWidth={0.7}
    icon={isText ? undefined : icon}
    text={isText ? text : undefined}
    iconSize={iconStyle?.width || 18}
    onPress={onPress}
  />
);

// ── Library Page Header ──────────────────────────────────────────────
export default function LibraryPageHeaders({
  colors,
  topInset = 0,
  showBack = true,
  onBack,
  actions = [],
  title,
  showSearch = true,
  searchValue = "",
  onSearchChange,
  searchPlaceholder = "Search",
  transparent = false,
  menuItems,
  showDefaultMenu = false,
}: Props) {
  const { colors: C, isDark } = useThemeColors(colors);
  const styles = useMemo(() => createStyles(C, isDark), [C, isDark]);

  const hasTitle = !!(title && title.trim());
  const hasMenu = showDefaultMenu || (menuItems && menuItems.length > 0);

  const renderRight = () => (
    <View style={styles.topRight}>
      {actions.map((a, i) => (
        <GlassIconBtn
          key={a.key || `action_${i}`}
          colors={C}
          icon={a.icon}
          isText={a.isText}
          text={a.text}
          iconStyle={a.iconStyle}
          onPress={a.onPress}
        />
      ))}
      {hasMenu && (
        <DropdownMenu
          colors={C}
          items={menuItems}
          showDefaultMenu={showDefaultMenu}
          top={50}
          right={16}
          renderTrigger={(open) => (
            <GlassIconButton colors={C} size={GLASS_BTN_SIZE} borderWidth={0.7} onPress={open}>
              <MoreVerticalIcon size={20} color={isDark ? "#fff" : "#000"} />
            </GlassIconButton>
          )}
        />
      )}
    </View>
  );

  if (transparent) {
    return (
      <View
        pointerEvents="box-none"
        style={[styles.floatingBar, { paddingTop: topInset + 8 }]}
      >
        {showBack ? (
          <GlassIconBtn
            colors={C}
            icon={BACK_ICON}
            iconStyle={{ width: 16, height: 16 }}
            onPress={onBack || (() => { })}
          />
        ) : (
          <View style={{ width: GLASS_BTN_SIZE }} />
        )}
        {renderRight()}
      </View>
    );
  }

  return (
    <>
      <View style={[styles.topBar, { paddingTop: topInset + 8 }]}>
        {showBack ? (
          <GlassIconBtn
            colors={C}
            icon={BACK_ICON}
            iconStyle={{ width: 16, height: 16 }}
            onPress={onBack || (() => { })}
          />
        ) : (
          <View style={{ width: GLASS_BTN_SIZE }} />
        )}
        {renderRight()}
      </View>

      {(hasTitle || showSearch) && (
        <View style={styles.stickyHeader}>
          {hasTitle ? <Text style={styles.title}>{title}</Text> : null}

          {showSearch && (
            <View style={styles.searchWrap}>
              <TextInput
                value={searchValue}
                onChangeText={onSearchChange}
                placeholder={searchPlaceholder}
                placeholderTextColor={C.textSecondary}
                style={styles.searchInput}
                returnKeyType="search"
                autoCapitalize="none"
                autoCorrect={false}
                selectionColor={C.primary}
              />
              {searchValue.length > 0 && (
                <TouchableOpacity onPress={() => onSearchChange?.("")}>
                  <Text style={styles.clearIcon}>✕</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      )}
    </>
  );
}

// ── Styles ───────────────────────────────────────────────────────────
const createStyles = (C: any, isDark: boolean) =>
  StyleSheet.create({
    topBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingBottom: 8,
      backgroundColor: "transparent",
    },

    floatingBar: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      zIndex: 20,
      elevation: 20,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingBottom: 8,
      backgroundColor: "transparent",
    },

    topRight: { flexDirection: "row", alignItems: "center", gap: 8 },

    stickyHeader: {
      backgroundColor: C.background,
      zIndex: 10,
    },
    title: {
      color: C.text,
      fontSize: 28,
      fontWeight: "800",
      letterSpacing: -0.5,
      paddingHorizontal: 16,
      marginTop: 8,
      marginBottom: 12,
      fontFamily: FONT,
      marginLeft: 4,
    },
    searchWrap: {
      flexDirection: "row",
      alignItems: "center",
      marginHorizontal: 16,
      marginBottom: 12,
      backgroundColor: C.surface,
      borderRadius: 10,
      paddingHorizontal: 14,
      height: 49,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: C.border,
    },
    searchInput: {
      flex: 1,
      color: C.text,
      fontSize: 16,
      paddingVertical: 0,
      fontFamily: FONT,
    },
    clearIcon: { color: C.textMuted, fontSize: 14, paddingLeft: 8 },
  });