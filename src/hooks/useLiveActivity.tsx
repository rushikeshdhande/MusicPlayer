
// src/hooks/useLiveActivity.tsx

import { useCallback, useEffect, useMemo, useRef } from "react";
import { Platform } from "react-native";
import { usePlayerStore } from "../stores/playerStore";

export type NowPlayingData = {
  title: string;
  artist: string;
  isPlaying: boolean;
  progress: number;
};

// iOS Live Activity is disabled because expo-widgets was removed.
const IOS_LIVE_ACTIVITY_ENABLED = false;

type IOSActivity = {
  update: (data: NowPlayingData) => Promise<void>;
  end: (dismissalPolicy: "default") => Promise<void>;
};

function getIosActivity(): any {
  if (!IOS_LIVE_ACTIVITY_ENABLED || Platform.OS !== "ios") return null;

  try {
    const mod = require("./musicLiveActivityIos");
    return mod?.MusicLiveActivity ?? null;
  } catch (e) {
    console.log("[LiveActivity] iOS module unavailable:", e);
    return null;
  }
}

export function useLiveActivity() {
  const iosInstance = useRef<IOSActivity | null>(null);
  const iosStarting = useRef<Promise<void> | null>(null);

  const update = useCallback(async (data: NowPlayingData) => {
    if (!IOS_LIVE_ACTIVITY_ENABLED || Platform.OS !== "ios") return;

    try {
      if (iosStarting.current) await iosStarting.current;
      await iosInstance.current?.update(data);
    } catch (e) {
      console.log("[LiveActivity] Update failed:", e);
    }
  }, []);

  const start = useCallback(async (data: NowPlayingData) => {
    if (!IOS_LIVE_ACTIVITY_ENABLED || Platform.OS !== "ios") return;

    if (iosInstance.current || iosStarting.current) {
      await update(data);
      return;
    }

    const factory = getIosActivity();
    if (!factory) return;

    iosStarting.current = (async () => {
      try {
        iosInstance.current = await factory.start(data);
      } catch (e) {
        console.log("[LiveActivity] Start failed:", e);
      } finally {
        iosStarting.current = null;
      }
    })();

    await iosStarting.current;
  }, [update]);

  const stop = useCallback(async () => {
    if (!IOS_LIVE_ACTIVITY_ENABLED || Platform.OS !== "ios") return;

    try {
      if (iosStarting.current) await iosStarting.current;

      if (iosInstance.current) {
        await iosInstance.current.end("default");
        iosInstance.current = null;
      }
    } catch (e) {
      console.log("[LiveActivity] Stop failed:", e);
    }
  }, []);

  return useMemo(() => ({ start, update, stop }), [start, update, stop]);
}

export function useLiveActivitySync() {
  const api = useLiveActivity();
  const apiRef = useRef(api);
  apiRef.current = api;

  const trackId = usePlayerStore((s) => s.currentTrack?.id);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const active = useRef(false);

  const snapshot = useCallback((): NowPlayingData | null => {
    const {
      currentTrack,
      isPlaying,
      position,
      duration,
    } = usePlayerStore.getState();

    if (!currentTrack) return null;

    const progress =
      duration > 0 ? Math.min(1, Math.max(0, position / duration)) : 0;

    return {
      title: currentTrack.title || "Untitled",
      artist: currentTrack.artist || "Various Artists",
      isPlaying,
      progress,
    };
  }, []);

  useEffect(() => {
    if (!IOS_LIVE_ACTIVITY_ENABLED || Platform.OS !== "ios") return;

    const data = snapshot();

    if (!data) {
      if (active.current) {
        active.current = false;
        apiRef.current.stop();
      }
      return;
    }

    if (!active.current) {
      active.current = true;
      apiRef.current.start(data);
    } else {
      apiRef.current.update(data);
    }
  }, [trackId, isPlaying, snapshot]);

  useEffect(() => {
    if (!IOS_LIVE_ACTIVITY_ENABLED || Platform.OS !== "ios" || !isPlaying) return;

    const timer = setInterval(() => {
      const data = snapshot();
      if (data && active.current) apiRef.current.update(data);
    }, 15000);

    return () => clearInterval(timer);
  }, [isPlaying, snapshot]);

  useEffect(() => {
    return () => {
      active.current = false;
      apiRef.current.stop();
    };
  }, []);
}
