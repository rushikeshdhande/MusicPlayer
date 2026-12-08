// src/components/common/DropdownMenu.tsx
// THE popup menu for every ⋮ button in the app. Write it once, use anywhere:
//
//   <DropdownMenu
//     items={[{ label: "Edit Pins", icon: <PinSongIcon/>, onPress }, "divider"]}
//     showDefaultMenu            // appends Settings + Account
//     renderTrigger={(open) => <MyButton onPress={open} />}
//   />
import React, { useCallback, useMemo } from "react";
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useThemeColors } from "../../hooks/useThemeColors";
import { navigateToRoute } from "../../utils/navigation";
import { APP_FONT_FAMILY } from "../../utils/globalFont";
import { useAnimatedPopup } from "../../hooks/useAnimatedPopup";

export type DropdownItem = {
  key?: string;
  label: string;
  /** Element receives nothing — pass it already coloured, or use `renderIcon`. */
  renderIcon?: (color: string) => React.ReactNode;
  onPress?: () => void;
  /** Used when `onPress` is missing: navigates (searching parent navigators). */
  screenName?: string;
  /** Hide without having to filter the array at the call-site. */
  hidden?: boolean;
  destructive?: boolean;
};
export type DropdownEntry = DropdownItem | "divider";

export const DEFAULT_MENU_ITEMS: DropdownItem[] = [
  { key: "settings", label: "Settings", screenName: "Settings" },
  { key: "account", label: "Account", screenName: "Account" },
];

type Props = {
  items?: DropdownEntry[];
  /** Append Settings + Account (separated by a divider when other items exist). */
  showDefaultMenu?: boolean;
  /** Render the ⋮ button. Call `open()` from its onPress. */
  renderTrigger: (open: () => void) => React.ReactNode;
  /** Distance from the top of the screen, added to the safe-area inset. */
  top?: number;
  right?: number;
  width?: number;
  /** Colour overrides (merged over the app theme). */
  colors?: Record<string, any>;
};

export default function DropdownMenu({
  items = [],
  showDefaultMenu = false,
  renderTrigger,
  top = 56,
  right = 16,
  width,
  colors,
}: Props) {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { colors: C, isDark } = useThemeColors(colors);
  const popup = useAnimatedPopup();

  const entries = useMemo<DropdownEntry[]>(() => {
    const base = items.filter((i) => i === "divider" || !(i as DropdownItem).hidden);
    if (!showDefaultMenu) return base;
    return base.length ? [...base, "divider", ...DEFAULT_MENU_ITEMS] : DEFAULT_MENU_ITEMS;
  }, [items, showDefaultMenu]);

  const hasIcons = entries.some((e) => e !== "divider" && !!e.renderIcon);
  const popupWidth = width ?? (hasIcons ? 165 : 130);

  const textColor = isDark ? "#ffffff" : "#000000";
  const dividerColor = isDark ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.08)";

  const handle = useCallback(
    (item: DropdownItem) => {
      popup.close(() => {
        if (item.onPress) return item.onPress();
        if (item.screenName) navigateToRoute(nav, item.screenName);
      });
    },
    [popup, nav],
  );

  return (
    <>
      {renderTrigger(popup.open)}

      <Modal
        visible={popup.visible}
        transparent
        animationType="none"
        statusBarTranslucent
        onShow={popup.onShow}
        onRequestClose={() => popup.close()}
      >
        <Pressable style={styles.backdrop} onPress={() => popup.close()}>
          <Animated.View
            style={[
              styles.card,
              {
                top: insets.top + top,
                right,
                width: popupWidth,
                borderColor: isDark ? "rgba(255,255,255,0.25)" : "rgba(0,0,0,0.18)",
                backgroundColor: isDark
                  ? "rgba(28,28,30,0.98)"
                  : "rgba(250,250,250,0.99)",
                opacity: popup.opacity,
                transform: [{ scale: popup.scale }],
                transformOrigin: "top right",
                shadowOpacity: isDark ? 0.35 : 0.12,
                shadowRadius: isDark ? 16 : 12,
              } as any,
            ]}
          >
            <Pressable onPress={(e) => e.stopPropagation()}>
              <ScrollView
                style={{ maxHeight: 400 }}
                showsVerticalScrollIndicator={false}
                bounces={false}
              >
                <View style={{ paddingVertical: 6 }}>
                  {entries.map((entry, i) => {
                    if (entry === "divider") {
                      return (
                        <View
                          key={`divider_${i}`}
                          style={[styles.divider, { backgroundColor: dividerColor }]}
                        />
                      );
                    }
                    const color = entry.destructive ? C.error ?? "#ff453a" : textColor;
                    return (
                      <TouchableOpacity
                        key={entry.key ?? `${entry.label}_${i}`}
                        style={[styles.row, entry.renderIcon && styles.rowWithIcon]}
                        activeOpacity={0.7}
                        onPress={() => handle(entry)}
                      >
                        {entry.renderIcon?.(color)}
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.label,
                            entry.renderIcon && { marginLeft: 10 },
                            { color },
                          ]}
                        >
                          {entry.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "transparent" },
  card: {
    position: "absolute",
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
  },
  row: { paddingHorizontal: 14, paddingVertical: 12 },
  rowWithIcon: { flexDirection: "row", alignItems: "center" },
  label: { fontSize: 15, fontWeight: "500", fontFamily: APP_FONT_FAMILY },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 6,
    marginHorizontal: 12,
  },
});
