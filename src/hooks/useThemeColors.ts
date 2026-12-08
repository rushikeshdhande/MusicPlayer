// src/hooks/useThemeColors.ts
// ONE place that turns whatever useTheme() returns into a flat colour object.
// Previously copy-pasted (12 files) as a nested ternary.
import { useMemo } from "react";
import { useTheme } from "./useTheme";

export const FALLBACK_COLORS = {
  background: "#000000",
  surface: "#121216",
  text: "#ffffff",
  textSecondary: "#98989e",
  textMuted: "#71717a",
  primary: "#f92c47",
  border: "#22222a",
  popupColour: "#1c1c1e",
  isDark: true,
};

/** Accepts a flat theme, `{colors}` or `{theme}` shaped object. */
export const normalizeTheme = (raw: any): Record<string, any> => {
  if (raw && typeof raw === "object" && raw.background) return raw;
  if (raw?.colors && typeof raw.colors === "object") return raw.colors;
  if (raw?.theme && typeof raw.theme === "object") return raw.theme;
  return {};
};

const isLightHex = (raw?: string | null): boolean => {
  if (!raw || typeof raw !== "string") return false;
  let h = raw.trim().replace(/^#/, "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (h.length === 8) h = h.slice(0, 6);
  if (h.length !== 6) return false;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return false;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.55;
};

export const deriveIsDark = (C: any): boolean => {
  if (typeof C?.isDark === "boolean") return C.isDark;
  if (C?.mode === "light") return false;
  if (C?.mode === "dark") return true;
  return !isLightHex(C?.background ?? C?.surface);
};

/**
 * const { colors, isDark } = useThemeColors();
 * Optional `overrides` (e.g. a `colors` prop) are merged on top.
 */
export function useThemeColors(overrides?: Record<string, any> | null) {
  const raw = useTheme() as any;
  return useMemo(() => {
    const colors: Record<string, any> = {
      ...FALLBACK_COLORS,
      ...normalizeTheme(raw),
      ...(overrides || {}),
    };
    return { colors, isDark: deriveIsDark(colors), raw };
  }, [raw, overrides]);
}
