// src/hooks/useAnimatedPopup.ts
// Open/close animation + "double-tap while closing" guard for any popup that
// lives inside a <Modal>. Replaces the copy-pasted scale/opacity/closing-ref
// blocks in Header, LibraryPageHeaders, etc.
import { useCallback, useRef, useState } from "react";
import { Animated, Easing } from "react-native";

type Options = {
  fromScale?: number;
  openMs?: number;
  closeMs?: number;
};

export function useAnimatedPopup({
  fromScale = 0.92,
  openMs = 160,
  closeMs = 120,
}: Options = {}) {
  const [visible, setVisible] = useState(false);
  const scale = useRef(new Animated.Value(fromScale)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const closing = useRef(false);

  const open = useCallback(() => {
    closing.current = false;
    scale.setValue(fromScale);
    opacity.setValue(0);
    setVisible(true);
  }, [scale, opacity, fromScale]);

  /** Pass to <Modal onShow>: starts once the Modal is actually on screen. */
  const onShow = useCallback(() => {
    Animated.parallel([
      Animated.timing(scale, {
        toValue: 1,
        duration: openMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: openMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [scale, opacity, openMs]);

  /** Animates out, hides the Modal, THEN runs `after` (so navigation never races the Modal). */
  const close = useCallback(
    (after?: () => void) => {
      if (closing.current) return;
      closing.current = true;
      Animated.parallel([
        Animated.timing(scale, {
          toValue: fromScale,
          duration: closeMs,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: closeMs,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(() => {
        closing.current = false;
        setVisible(false);
        after?.();
      });
    },
    [scale, opacity, fromScale, closeMs],
  );

  return { visible, open, close, onShow, scale, opacity };
}
