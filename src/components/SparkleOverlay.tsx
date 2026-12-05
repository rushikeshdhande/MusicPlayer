import React, { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";

type Sparkle = {
  top: number;
  left: number;
  size: number;
  delay: number;
  duration: number;
  color: string;
};

const DEFAULT_COLORS = [
  "#FFFFFF",
  "#FFE9A8",
  "#FFD27A",
  "#BFE9FF",
  "#FFFFFF",
];

/**
 * Lightweight sparkle layer.
 * - Deterministic positions (no re-randomise on re-render).
 * - Pure Animated API (no extra deps).
 * - pointerEvents="none" so it never blocks the hero.
 */
export default function SparkleOverlay({
  count = 18,
  width,
  height,
  colors = DEFAULT_COLORS,
  seed = 7,
}: {
  count?: number;
  width: number;
  height: number;
  colors?: string[];
  seed?: number;
}) {
  // Simple seeded PRNG so positions don't jump between renders.
  const rand = (i: number) => {
    const x = Math.sin(seed * 9301 + i * 49297) * 233280;
    return x - Math.floor(x);
  };

  const sparkles: Sparkle[] = useMemo(() => {
    const arr: Sparkle[] = [];
    for (let i = 0; i < count; i++) {
      const r1 = rand(i * 4 + 1);
      const r2 = rand(i * 4 + 2);
      const r3 = rand(i * 4 + 3);
      const r4 = rand(i * 4 + 4);
      arr.push({
        top: r1 * height,
        left: r2 * width,
        size: 3 + r3 * 5, // 3–8px
        delay: r4 * 2400,
        duration: 1400 + r3 * 1600,
        color: colors[Math.floor(r4 * colors.length) % colors.length],
      });
    }
    return arr;
  }, [count, width, height, colors, seed]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {sparkles.map((s, i) => (
        <SparkleDot key={i} {...s} />
      ))}
    </View>
  );
}

function SparkleDot({ top, left, size, delay, duration, color }: Sparkle) {
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, {
          toValue: 1,
          duration,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(v, {
          toValue: 0,
          duration,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v, delay, duration]);

  // Twinkle: fade + tiny scale pulse.
  const opacity = v.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 1, 0],
  });
  const scale = v.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.4, 1.2, 0.4],
  });

  return (
    <Animated.View
      style={{
        position: "absolute",
        top,
        left,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity,
        transform: [{ scale }],
        // soft glow
        shadowColor: color,
        shadowOpacity: 0.9,
        shadowRadius: size,
        shadowOffset: { width: 0, height: 0 },
        elevation: 4,
      }}
    />
  );
}