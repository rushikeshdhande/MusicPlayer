// src/screens/Settings/SettingsScreen.tsx
import React, { useCallback, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  TouchableOpacity,
  Modal,
  Pressable,
  Linking,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import Svg, { Path } from "react-native-svg";
import * as Application from "expo-application";
import Constants from "expo-constants";

import { useTheme } from "../../hooks/useTheme";
import { useSettingsStore } from "../../store/settingsStore";
import { useExtraSettings } from "../../store/extraSettingsStore";
import { useMediaScanner } from "../../hooks/useMediaScanner";
import { safeGoBack } from "../../utils/navigation";
import { showToast } from "../../utils/toast";
import type { ThemeMode } from "../../types";
import TopStatusGlass from "../../components/layout/TopStatusGlass";

// IMPORTS FOR REMOTE CATALOG
import {
  REMOTE_ALBUMS,
  ALL_SONGS,
} from "../../services/api/remoteAlbums";
import { notifyCatalogChanged } from "../../services/api/catalogEvents";
import { refreshRemoteAlbums } from "../../services/api/remoteCatalog";

const SYSTEM_FONT = Platform.select({
  ios: "System",
  android: "sans-serif",
  default: "sans-serif",
});
const ACCENT = "#f92c47";
const DANGER = "#ff3b30";
const SWITCH_COLOR = "#007AFF";

const PORTFOLIO_FALLBACK = "https://rushikeshdhande.in/";
const CONTACT_EMAIL = "rushicdhande@gmail.com";
const SUPPORT_WHATSAPP = "919322069899";

const THEME_OPTIONS: { key: ThemeMode; label: string }[] = [
  { key: "light", label: "Light" },
  { key: "dark", label: "Dark" },
  { key: "system", label: "System Default" },
];

function getPortfolioUrl(): string {
  const fromConfig =
    (Constants.expoConfig?.extra as any)?.portfolioUrl ??
    (Constants as any).manifest?.extra?.portfolioUrl ??
    (Constants as any).manifest2?.extra?.expoClient?.extra?.portfolioUrl;

  return typeof fromConfig === "string" && fromConfig.length > 0
    ? fromConfig
    : PORTFOLIO_FALLBACK;
}

const BackArrowIcon = ({
  size = 22,
  color = "#000",
}: {
  size?: number;
  color?: string;
}) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      fill={color}
      d="M7.82843 10.9999H20V12.9999H7.82843L13.1924 18.3638L11.7782 19.778L4 11.9999L11.7782 4.22168L13.1924 5.63589L7.82843 10.9999Z"
    />
  </Svg>
);

const ChevronIcon = ({ size = 14, color = "#c4c4c6" }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M9 6l6 6-6 6"
      stroke={color}
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

function SettingsSection({
  title,
  children,
  theme,
}: {
  title: string;
  children: React.ReactNode;
  theme: any;
}) {
  const isDark = theme.mode === "dark";
  return (
    <View style={styles.section}>
      <Text
        style={[styles.sectionTitle, { color: isDark ? "#8e8e93" : "#6e6e73" }]}
      >
        {title.toUpperCase()}
      </Text>
      <View
        style={[
          styles.card,
          { backgroundColor: isDark ? "#1c1c1e" : "#ffffff" },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

type RowProps = {
  title: string;
  subtitle?: string;
  value?: string;
  accessory?: React.ReactNode;
  onPress?: () => void;
  isLast?: boolean;
  destructive?: boolean;
  theme: any;
};

function SettingsRow({
  title,
  subtitle,
  value,
  accessory,
  onPress,
  isLast,
  destructive,
  theme,
}: RowProps) {
  const isDark = theme.mode === "dark";
  const textColor = destructive ? DANGER : theme.text;

  return (
    <>
      <TouchableOpacity
        onPress={onPress}
        disabled={!onPress}
        activeOpacity={0.6}
        style={styles.row}
      >
        <View style={styles.rowLeft}>
          <Text style={[styles.rowTitle, { color: textColor }]}>{title}</Text>
          {subtitle ? (
            <Text
              style={[
                styles.rowSubtitle,
                { color: isDark ? "#8e8e93" : "#6e6e73" },
              ]}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        {value ? (
          <Text
            style={[styles.rowValue, { color: isDark ? "#8e8e93" : "#6e6e73" }]}
          >
            {value}
          </Text>
        ) : null}

        {accessory ? (
          <View style={styles.rowAccessory}>{accessory}</View>
        ) : onPress ? (
          <View style={styles.rowAccessory}>
            <ChevronIcon color={isDark ? "#8e8e93" : "#c4c4c6"} />
          </View>
        ) : null}
      </TouchableOpacity>

      {!isLast && (
        <View
          style={[
            styles.divider,
            { backgroundColor: isDark ? "#38383a" : "#e5e5ea" },
          ]}
        />
      )}
    </>
  );
}

function Toggle({
  value,
  onChange,
  color = SWITCH_COLOR,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  color?: string;
}) {
  return (
    <Switch
      value={value}
      onValueChange={onChange}
      trackColor={{ true: color, false: "#e5e5ea" }}
      thumbColor={"#ffffff"}
      ios_backgroundColor="#e5e5ea"
    />
  );
}

type ModalOption = {
  text: string;
  onPress?: () => void;
  destructive?: boolean;
};

type ModalState = {
  title: string;
  message?: string;
  options: ModalOption[];
} | null;

function SettingsModal({
  state,
  onClose,
  theme,
}: {
  state: ModalState;
  onClose: () => void;
  theme: any;
}) {
  const lastRef = useRef<ModalState>(null);
  if (state) lastRef.current = state;
  const view = state ?? lastRef.current;
  const isDark = theme.mode === "dark";

  return (
    <Modal
      visible={!!state}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.modalCard,
            {
              backgroundColor: isDark ? "#1c1c1e" : "#ffffff",
              borderColor: isDark ? "#38383a" : "#e5e5ea",
              paddingBottom: 6,
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {view?.title ? (
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              {view.title}
            </Text>
          ) : null}

          {view?.message ? (
            <Text
              style={[
                styles.modalMessage,
                { color: isDark ? "#8e8e93" : "#6e6e73" },
              ]}
            >
              {view.message}
            </Text>
          ) : null}

          <View
            style={[
              styles.modalDivider,
              { backgroundColor: isDark ? "#38383a" : "#e5e5ea" },
            ]}
          />

          {(view?.options ?? []).map((opt, idx, arr) => {
            const isLast = idx === arr.length - 1;
            const color = opt.destructive ? DANGER : theme.iconsColour;

            return (
              <TouchableOpacity
                key={`${opt.text}-${idx}`}
                activeOpacity={0.6}
                style={[
                  styles.modalOption,
                  !isLast && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: isDark ? "#38383a" : "#e5e5ea",
                  },
                ]}
                onPress={() => {
                  onClose();
                  if (opt.onPress) setTimeout(() => opt.onPress?.(), 150);
                }}
              >
                <Text
                  style={[
                    styles.modalOptionText,
                    { color, fontWeight: opt.destructive ? "600" : "400" },
                  ]}
                >
                  {opt.text}
                </Text>
              </TouchableOpacity>
            );
          })}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function ThemePopup({
  visible,
  onClose,
  current,
  onSelect,
  accent,
  isDark,
}: {
  visible: boolean;
  onClose: () => void;
  current: ThemeMode;
  onSelect: (key: ThemeMode, label: string) => void;
  accent: string;
  isDark: boolean;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.modalCard,
            {
              backgroundColor: isDark ? "#1c1c1e" : "#ffffff",
              borderColor: isDark ? "#38383a" : "#e5e5ea",
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <Text
            style={[styles.modalTitle, { color: isDark ? "#fff" : "#000" }]}
          >
            Theme
          </Text>

          {THEME_OPTIONS.map((opt) => {
            const selected = current === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                activeOpacity={0.6}
                style={styles.themeRow}
                onPress={() => onSelect(opt.key, opt.label)}
              >
                <View style={styles.themeRowLeft}>
                  <Text
                    style={[
                      styles.themeLabel,
                      { color: isDark ? "#fff" : "#000" },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </View>
                {selected && (
                  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                    <Path
                      d="M20 6L9 17l-5-5"
                      stroke={accent}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                )}
              </TouchableOpacity>
            );
          })}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export default function SettingsScreen() {
  const theme = useTheme() as any;
  const nav = useNavigation<any>();
  const s = useSettingsStore();
  const x = useExtraSettings();
  const { scanEverything } = useMediaScanner();

  const insets = useSafeAreaInsets();

  const isDark = theme.mode === "dark";
  const accent = theme.iconsColour ?? ACCENT;

  const glassBg = isDark ? "rgba(255, 255, 255, 0.12)" : "rgba(0, 0, 0, 0.08)";
  const glassBorder = isDark
    ? "rgba(255, 255, 255, 0.25)"
    : "rgba(0, 0, 0, 0.15)";

  const [modal, setModal] = useState<ModalState>(null);
  const closeModal = useCallback(() => setModal(null), []);

  const [themeOpen, setThemeOpen] = useState(false);
  const [scanning, setScanning] = useState(false);

  const appVersion =
    Constants.expoConfig?.version ??
    Application.nativeApplicationVersion ??
    "1.0.0";

  const versionCode: string | null =
    Constants.expoConfig?.android?.versionCode != null
      ? String(Constants.expoConfig.android.versionCode)
      : (Application.nativeBuildVersion ?? null);

  const portfolioUrl = getPortfolioUrl();

  const currentThemeLabel =
    s.theme === "light"
      ? "Light"
      : s.theme === "system"
        ? "System Default"
        : "Dark";

  const openPortfolio = useCallback(async () => {
    try {
      const supported = await Linking.canOpenURL(portfolioUrl);
      if (!supported) return showToast("Cannot open link");
      await Linking.openURL(portfolioUrl);
    } catch (error) {
      showToast("Cannot open link");
    }
  }, [portfolioUrl]);

  const openSupportChat = useCallback(async () => {
    const message = encodeURIComponent(
      "Hi, I need support with the Music app.",
    );
    const appUrl = `whatsapp://send?phone=${SUPPORT_WHATSAPP}&text=${message}`;
    const webUrl = `https://wa.me/${SUPPORT_WHATSAPP}?text=${message}`;

    try {
      const hasApp = await Linking.canOpenURL(appUrl).catch(() => false);
      await Linking.openURL(hasApp ? appUrl : webUrl);
    } catch {
      showToast("Cannot open WhatsApp");
    }
  }, []);

  const openEmail = useCallback(async () => {
    try {
      const url = `mailto:${CONTACT_EMAIL}`;
      const supported = await Linking.canOpenURL(url);
      if (!supported) return showToast("Cannot open email app");
      await Linking.openURL(url);
    } catch (error) {
      showToast("Cannot open email app");
    }
  }, []);

  const onRescan = useCallback(async () => {
    if (scanning) return;
    try {
      setScanning(true);
      showToast("Scanning media...");
      await scanEverything();
      showToast("Rescan complete");
    } catch (error) {
      showToast("Rescan failed");
    } finally {
      setScanning(false);
    }
  }, [scanEverything, scanning]);

  const handleSelectTheme = useCallback(
    (key: ThemeMode, label: string) => {
      s.setTheme(key);
      setThemeOpen(false);
      showToast(`Theme: ${label}`);
    },
    [s],
  );

  const toggleRemoteSongs = useCallback(
    async (v: boolean) => {
      s.setRemoteSongsEnabled(v);

      if (!v) {
        // Turned OFF: Instantly clear the remote catalog and refresh UI
        REMOTE_ALBUMS.splice(0, REMOTE_ALBUMS.length);
        ALL_SONGS.splice(0, ALL_SONGS.length);
        notifyCatalogChanged();
        showToast("Remote Songs removed from library");
      } else {
        // Turned ON: Fetch and reload remote songs
        showToast("Fetching remote songs...");
        await refreshRemoteAlbums();
        showToast("Remote Songs loaded");
      }
    },
    [s],
  );

  const toggleLocalSongs = useCallback(
    (v: boolean) => {
      s.setLocalSongsEnabled(v);
      showToast(v ? "Local Songs enabled" : "Local Songs disabled");
    },
    [s],
  );

  return (
    <View
      style={[styles.root, { backgroundColor: isDark ? "#000000" : "#f2f2f7" }]}
    >
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 20,
          paddingBottom: 60,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.scrollingHeader}>
          <Text style={[styles.headerTitle, { color: theme.text }]}>
            Settings
          </Text>
        </View>

        <SettingsSection title="Media" theme={theme}>
          <SettingsRow
            theme={theme}
            title="Rescan Now"
            subtitle={scanning ? "Scanning..." : "Refresh audio library"}
            onPress={onRescan}
          />
          <SettingsRow
            theme={theme}
            title="Enable Local Songs"
            subtitle="Show songs from this device"
            accessory={
              <Toggle
                value={!!s.localSongsEnabled}
                onChange={toggleLocalSongs}
              />
            }
          />
          <SettingsRow
            theme={theme}
            title="Enable Remote Songs"
            subtitle="Fetch songs from the online catalog"
            accessory={
              <Toggle
                value={!!s.remoteSongsEnabled}
                onChange={toggleRemoteSongs}
              />
            }
            isLast
          />
        </SettingsSection>

        <SettingsSection title="Appearance" theme={theme}>
          <SettingsRow
            theme={theme}
            title="Theme"
            value={currentThemeLabel}
            onPress={() => setThemeOpen(true)}
          />
          <SettingsRow
            theme={theme}
            title="Dynamic Artwork Background"
            subtitle="Colour the player from the artwork"
            accessory={
              <Toggle
                value={!!s.dynamicBg}
                onChange={(v) => {
                  s.setDynamicBg(v);
                  showToast(v ? "Dynamic BG ON" : "Dynamic BG OFF");
                }}
              />
            }
            isLast
          />
        </SettingsSection>

        <SettingsSection title="About" theme={theme}>
          <SettingsRow
            theme={theme}
            title="Get Support"
            onPress={openSupportChat}
            isLast
          />
        </SettingsSection>

        <View style={styles.footerSection}>
          <Text
            style={[
              styles.footerContact,
              { color: isDark ? "#8e8e93" : "#6e6e73" },
            ]}
          >
            Version {appVersion}
            {versionCode ? ` (${versionCode})` : ""}
          </Text>
          <Text
            style={[
              styles.footerContact,
              { color: isDark ? "#8e8e93" : "#6e6e73", marginTop: 4 },
            ]}
          >
            Copyright © {new Date().getFullYear()} Rushi Inc. All rights are
            reserved.
          </Text>
        </View>
      </ScrollView>

      <TouchableOpacity
        onPress={() => safeGoBack(nav)}
        style={[
          styles.stickyBackBtn,
          {
            top: insets.top + 28,
            backgroundColor: glassBg,
            borderColor: glassBorder,
          },
        ]}
        hitSlop={10}
        activeOpacity={0.7}
      >
        <BackArrowIcon size={22} color={theme.text} />
      </TouchableOpacity>

      <TopStatusGlass />

      <ThemePopup
        visible={themeOpen}
        onClose={() => setThemeOpen(false)}
        current={s.theme}
        onSelect={handleSelectTheme}
        accent={accent}
        isDark={isDark}
      />

      <SettingsModal state={modal} onClose={closeModal} theme={theme} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollingHeader: {
    height: 52,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 0,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: SYSTEM_FONT,
    fontWeight: "600",
    textAlign: "center",
  },
  stickyBackBtn: {
    position: "absolute",
    left: 16,
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    borderWidth: 1,
  },
  section: { marginTop: 24 },
  sectionTitle: {
    fontSize: 13,
    fontFamily: SYSTEM_FONT,
    fontWeight: "400",
    marginBottom: 8,
    marginLeft: 16,
    textTransform: "uppercase",
  },
  card: { marginHorizontal: 16, borderRadius: 10, overflow: "hidden" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 44,
  },
  rowLeft: { flex: 1, minWidth: 0 },
  rowTitle: {
    fontSize: 17,
    fontFamily: SYSTEM_FONT,
    fontWeight: "400",
    letterSpacing: -0.2,
  },
  rowSubtitle: {
    fontSize: 13,
    fontFamily: SYSTEM_FONT,
    fontWeight: "400",
    marginTop: 4,
    lineHeight: 18,
  },
  rowValue: {
    fontSize: 17,
    fontFamily: SYSTEM_FONT,
    fontWeight: "400",
    marginLeft: 12,
  },
  rowAccessory: { marginLeft: 12 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  footerSection: {
    marginTop: 32,
    marginBottom: 8,
    alignItems: "flex-start",
    paddingHorizontal: 32,
  },
  footerContact: {
    fontSize: 16,
    fontFamily: SYSTEM_FONT,
    fontWeight: "400",
    textAlign: "left",
    lineHeight: 18,
    opacity: 0.85,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  modalCard: {
    width: "100%",
    maxWidth: 320,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  modalTitle: {
    fontSize: 17,
    fontFamily: SYSTEM_FONT,
    fontWeight: "600",
    textAlign: "center",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 4,
  },
  modalMessage: {
    fontSize: 13,
    fontFamily: SYSTEM_FONT,
    fontWeight: "400",
    textAlign: "center",
    lineHeight: 18,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  modalDivider: { height: StyleSheet.hairlineWidth },
  modalOption: {
    paddingVertical: 14,
    paddingHorizontal: 30,
    alignItems: "center",
  },
  modalOptionText: { fontSize: 17, fontFamily: SYSTEM_FONT },
  themeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  themeRowLeft: { flex: 1 },
  themeLabel: { fontSize: 17, fontFamily: SYSTEM_FONT },
});
