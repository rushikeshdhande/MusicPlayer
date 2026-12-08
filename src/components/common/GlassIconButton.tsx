// src/components/common/GlassIconButton.tsx
// Round "glass" header button (back / plus / ⋮ / text). One implementation for
// Header.tsx and LibraryPageHeaders.tsx.
import React from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useThemeColors } from "../../hooks/useThemeColors";

type Props = {
  onPress?: () => void;
  /** Component, element, or image `require()`; or use `text`. */
  icon?: any;
  text?: string;
  iconSize?: number;
  size?: number;
  /** Thin border width (Header used 1 / 0.8, library 0.7). */
  borderWidth?: number;
  /** Paint an opaque dark disc under the glass (Header on dark themes). */
  solid?: boolean;
  colors?: Record<string, any>;
  children?: React.ReactNode;
};

export default function GlassIconButton({
  onPress,
  icon,
  text,
  iconSize = 18,
  size = 38,
  borderWidth = 0.8,
  solid = false,
  colors,
  children,
}: Props) {
  const { isDark } = useThemeColors(colors);
  const fg = isDark ? "#ffffff" : "#000000";

  let content: React.ReactNode = children;
  if (!content) {
    if (text != null) {
      content = <Text style={{ fontSize: 20, lineHeight: 22, color: fg }}>{text}</Text>;
    } else if (typeof icon === "function") {
      const Icon = icon;
      content = <Icon color={fg} size={iconSize} />;
    } else if (React.isValidElement(icon)) {
      content = React.cloneElement(icon as React.ReactElement<any>, {
        color: fg,
        size: iconSize,
      });
    } else if (icon) {
      content = (
        <Image
          source={icon}
          style={{ width: iconSize, height: iconSize, tintColor: fg }}
          resizeMode="contain"
          fadeDuration={0}
        />
      );
    }
  }

  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth,
          borderColor: isDark ? "rgba(255,255,255,0.25)" : "rgba(0,0,0,0.15)",
          backgroundColor: isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.08)",
        },
      ]}
    >
      {solid ? <View pointerEvents="none" style={styles.solid} /> : null}
      <TouchableOpacity
        onPress={onPress}
        style={styles.touch}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        activeOpacity={0.7}
      >
        {content}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: "hidden", alignItems: "center", justifyContent: "center" },
  solid: { ...StyleSheet.absoluteFill, backgroundColor: "#1a1a1a" },
  touch: { width: "100%", height: "100%", alignItems: "center", justifyContent: "center" },
});
