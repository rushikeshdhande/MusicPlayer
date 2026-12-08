import React from "react";
import { View, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";

type Props = {
  radius?: number;
  style?: StyleProp<ViewStyle>;
  blurTarget?: React.RefObject<any>;
  children?: React.ReactNode;
};

export default function GlassSurface({ radius = 20, style, blurTarget, children }: Props) {
  return (
    <View style={[styles.glass, { borderRadius: radius }, style]}>
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: "hidden" }]}
      >
        <BlurView
          intensity={20}
          tint="default"
          {...(blurTarget ? ({ blurMethod: "dimezisBlurView", blurTarget } as any) : {})}
          style={StyleSheet.absoluteFill}
        />
        <View style={[StyleSheet.absoluteFill, styles.fill]} />

        {/* ::before - top highlight */}
        <LinearGradient
          colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.8)", "rgba(255,255,255,0)"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.topLine}
        />

        {/* ::after - left highlight */}
        <LinearGradient
          colors={["rgba(255,255,255,0.8)", "rgba(255,255,255,0)", "rgba(255,255,255,0.3)"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.leftLine}
        />

        <View style={[StyleSheet.absoluteFill, styles.inset, { borderRadius: radius }]} />
      </View>

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  glass: {
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
    boxShadow: "0px 8px 32px rgba(0,0,0,0.1)",
  },
  fill: { backgroundColor: "rgba(255,255,255,0.05)" },
  topLine: { position: "absolute", top: 0, left: 0, right: 0, height: 1 },
  leftLine: { position: "absolute", top: 0, bottom: 0, left: 0, width: 1 },
  inset: {
    boxShadow:
      "inset 0px 1px 0px rgba(255,255,255,0.5), inset 0px -1px 0px rgba(255,255,255,0.1)",
  },
});