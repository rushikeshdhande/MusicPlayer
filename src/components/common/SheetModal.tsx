// src/components/common/SheetModal.tsx
// Bottom sheet that slides up/down over a dimmed backdrop, always the top layer.
//
//   <SheetModal visible={open} onClose={() => setOpen(false)}>
//     ...your content...
//   </SheetModal>
import React, { useEffect, useRef, useState } from "react";
import { Animated, Modal, Pressable, StyleSheet, View } from "react-native";

type Props = {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** Backdrop colour; use "transparent" for a no-dim sheet. */
  backdropColor?: string;
};

const HIDDEN_Y = 700;

export default function SheetModal({
  visible,
  onClose,
  children,
  backdropColor = "rgba(0,0,0,0.5)",
}: Props) {
  const [mounted, setMounted] = useState(visible);
  const translateY = useRef(new Animated.Value(HIDDEN_Y)).current;
  const backdrop = useRef(new Animated.Value(0)).current;

  // Mount first so the native-driven animation has a view to run on.
  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      Animated.parallel([
        Animated.timing(backdrop, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.spring(translateY, {
          toValue: 0,
          damping: 20,
          stiffness: 250,
          mass: 0.8,
          useNativeDriver: true,
        }),
      ]).start();
      return;
    }
    Animated.parallel([
      Animated.timing(backdrop, { toValue: 0, duration: 200, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: HIDDEN_Y, duration: 250, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [visible, mounted, backdrop, translateY]);

  if (!mounted) return null;

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: backdropColor, opacity: backdrop }]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>
        <Animated.View style={{ transform: [{ translateY }] }}>{children}</Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, justifyContent: "flex-end" } });
