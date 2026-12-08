// src/components/common/OptionsSheet.tsx
// THE "3-dot" page: slides up from the bottom, shows [image | name | album | artist],
// a divider, then a list of actions. Swipe down / tap outside / back to dismiss.
// No dim overlay by default (set `dim` if you want one).
//
//   const sheet = useOptionsSheet<Song>();
//   <TouchableOpacity onPress={() => sheet.open(song)}> ⋮ </TouchableOpacity>
//   <OptionsSheet
//     {...sheet.bind}
//     title={sheet.item?.title}
//     subtitle={sheet.item?.artist}
//     caption={sheet.item?.album}
//     artwork={<ArtworkBox uri={sheet.item?.artwork} size={76} />}
//     actions={[{ label: "Play Next", icon: (c) => <QueueIcon color={c}/>, onPress: ... }]}
//   />
// Only `actions` (the features) change per screen — layout lives here.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useThemeColors } from "../../hooks/useThemeColors";
import { APP_FONT_FAMILY } from "../../utils/globalFont";

export type OptionsAction = {
  key?: string;
  label: string;
  /** Icon node, or a function that receives the accent colour. */
  icon?: React.ReactNode | ((color: string) => React.ReactNode);
  destructive?: boolean;
  disabled?: boolean;
  hidden?: boolean;
  /** Runs AFTER the sheet has finished closing (safe to navigate / open modals). */
  onPress: () => void;
};

type Props = {
  visible: boolean;
  /** Called once the close animation has finished — clear your selected item here. */
  onClose: () => void;
  actions: OptionsAction[];
  title?: string;
  subtitle?: string;
  /** Small coloured line between title and subtitle (e.g. album). */
  caption?: string;
  /** Custom artwork node, or pass `artworkUri` for a plain image. */
  artwork?: React.ReactNode;
  artworkUri?: string | null;
  artworkSize?: number;
  /** Dim the screen behind the sheet. Default false (no overlay). */
  dim?: boolean;
  colors?: Record<string, any>;
};

export default function OptionsSheet({
  visible,
  onClose,
  actions,
  title,
  subtitle,
  caption,
  artwork,
  artworkUri,
  artworkSize = 76,
  dim = false,
  colors,
}: Props) {
  const { height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { colors: C } = useThemeColors(colors);

  const sheetY = useRef(new Animated.Value(winH)).current;
  const backdrop = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const sheetH = useRef(winH);
  const shown = useRef(false);
  const closing = useRef(false);
  const [, force] = useState(0);

  const reset = useCallback(() => {
    shown.current = false;
    closing.current = false;
    sheetY.setValue(winH);
    backdrop.setValue(0);
    drag.setValue(0);
  }, [winH, sheetY, backdrop, drag]);

  useEffect(() => {
    if (!visible) reset();
  }, [visible, reset]);

  /** Animate out → reset → onClose() → after(). Guarded against double taps. */
  const close = useCallback(
    (after?: () => void) => {
      if (closing.current) return;
      closing.current = true;
      Animated.parallel([
        Animated.timing(sheetY, {
          toValue: sheetH.current + 24,
          duration: 220,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(backdrop, { toValue: 0, duration: 220, useNativeDriver: true }),
      ]).start(() => {
        reset();
        onClose();
        after?.();
      });
    },
    [sheetY, backdrop, reset, onClose],
  );

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) =>
          g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          if (g.dy > 100 || g.vy > 0.8) {
            if (closing.current) return;
            closing.current = true;
            Animated.timing(drag, {
              toValue: winH,
              duration: 200,
              easing: Easing.in(Easing.quad),
              useNativeDriver: true,
            }).start(() => {
              reset();
              onClose();
            });
          } else {
            Animated.timing(drag, {
              toValue: 0,
              duration: 180,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }).start();
          }
        },
        onPanResponderTerminate: () =>
          Animated.timing(drag, { toValue: 0, duration: 180, useNativeDriver: true }).start(),
      }),
    [winH, drag, reset, onClose],
  );

  const onLayout = useCallback(
    (e: any) => {
      const h = e.nativeEvent.layout.height;
      if (h <= 0) return;
      sheetH.current = h;
      if (!visible || shown.current) return;
      shown.current = true;
      closing.current = false;
      drag.setValue(0);
      sheetY.setValue(h);
      backdrop.setValue(0);
      Animated.parallel([
        Animated.timing(sheetY, {
          toValue: 0,
          duration: 300,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(backdrop, {
          toValue: 1,
          duration: 250,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start();
      force((n) => n + 1);
    },
    [visible, sheetY, backdrop, drag],
  );

  if (!visible) return null;

  const accent = C.primary;
  const list = actions.filter((a) => !a.hidden);

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={() => close()}
    >
      <View style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => close()}>
          {dim ? (
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                {
                  backgroundColor: "rgb(250, 6, 6)",
                  opacity: Animated.multiply(
                    backdrop,
                    drag.interpolate({
                      inputRange: [0, winH],
                      outputRange: [1, 0],
                      extrapolate: "clamp",
                    }),
                  ),
                },
              ]}
            />
          ) : null}
        </Pressable>

        <Animated.View
          {...pan.panHandlers}
          onLayout={onLayout}
          style={[
            styles.card,
            {
              backgroundColor: C.popupColour ?? "#1c1c1e",
              borderColor: C.border,
              paddingBottom: insets.bottom + 8,
              transform: [{ translateY: Animated.add(sheetY, drag) }],
            },
          ]}
        >
          <View style={styles.header}>
            {artwork ??
              (artworkUri ? (
                <Image
                  source={{ uri: artworkUri }}
                  style={{ width: artworkSize, height: artworkSize, borderRadius: 8 }}
                />
              ) : null)}
            <View style={styles.headerText}>
              <Text style={[styles.title, { color: C.text }]} numberOfLines={1}>
                {title || "Options"}
              </Text>
              {!!caption && (
                <Text style={[styles.sub, { color: accent }]} numberOfLines={1}>
                  {caption}
                </Text>
              )}
              {!!subtitle && (
                <Text style={[styles.sub, { color: C.textSecondary }]} numberOfLines={1}>
                  {subtitle}
                </Text>
              )}
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: C.border }]} />

          {list.map((a, i) => {
            const fg = a.destructive ? "#ff453a" : C.text;
            return (
              <TouchableOpacity
                key={a.key ?? `${a.label}_${i}`}
                style={styles.item}
                activeOpacity={0.7}
                disabled={a.disabled}
                onPress={() => close(a.onPress)}
              >
                {typeof a.icon === "function" ? a.icon(a.destructive ? "#ff453a" : accent) : a.icon}
                <Text style={[styles.itemText, { color: fg }]} numberOfLines={1}>
                  {a.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </Animated.View>
      </View>
    </Modal>
  );
}

/** Holds the selected item for an OptionsSheet. */
export function useOptionsSheet<T = any>() {
  const [item, setItem] = useState<T | null>(null);
  const open = useCallback((it: T) => setItem(it), []);
  const clear = useCallback(() => setItem(null), []);
  return {
    item,
    open,
    close: clear,
    /** spread onto <OptionsSheet {...sheet.bind} /> */
    bind: { visible: item != null, onClose: clear },
  };
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  card: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    overflow: "hidden",
  },
  header: { flexDirection: "row", alignItems: "center", padding: 16 },
  headerText: { flex: 1, marginLeft: 16 },
  title: { fontSize: 15, fontWeight: "600", fontFamily: APP_FONT_FAMILY },
  sub: { fontSize: 15, marginTop: 3, fontFamily: APP_FONT_FAMILY },
  divider: { height: StyleSheet.hairlineWidth },
  item: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 14 },
  itemText: { marginLeft: 16, fontSize: 16, fontFamily: APP_FONT_FAMILY },
});
