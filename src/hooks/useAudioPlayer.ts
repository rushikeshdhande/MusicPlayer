// src/hooks/useAudioPlayer.ts
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RepeatMode } from "@rntp/player";
import { usePlayerStore } from "../stores/playerStore";
import { Song } from "../types";
import {
  getTrackPlayer,
  getTrackPlayerEnums,
  isTrackPlayerAvailable,
} from "../services/audio/trackPlayerSafe";
import { songToMediaItem } from "../services/audio/mediaItem";
import { waitForPlayerSetup } from "../services/audio/playerSetup";

type PlayingResult =
  | boolean
  | { playing: boolean; bufferingDuringPlay?: boolean };

interface SafeHooks {
  useIsPlaying: () => PlayingResult;
  useProgress: (interval?: number) => {
    position: number;
    duration: number;
    buffered: number;
  };
  useActiveMediaItem: () => any;
}

// ✅ FIX 1: module-level cache — required ONCE, not every render
let _safeHooksCache: SafeHooks | null = null;

function getSafeHooks(): SafeHooks {
  if (_safeHooksCache) return _safeHooksCache;

  const fallback: SafeHooks = {
    useIsPlaying: () => false,
    useProgress: () => ({ position: 0, duration: 0, buffered: 0 }),
    useActiveMediaItem: () => null,
  };

  if (!isTrackPlayerAvailable()) {
    _safeHooksCache = fallback;
    return fallback;
  }

  try {
    const mod = require("@rntp/player");
    _safeHooksCache = {
      useIsPlaying: mod.useIsPlaying ?? fallback.useIsPlaying,
      useProgress: mod.useProgress ?? fallback.useProgress,
      useActiveMediaItem: mod.useActiveMediaItem ?? fallback.useActiveMediaItem,
    };
  } catch (error) {
    console.error("[useAudioPlayer] Hook loading failed:", error);
    _safeHooksCache = fallback;
  }
  return _safeHooksCache;
}

const toNativeRepeat = (mode: "off" | "queue" | "track") =>
  mode === "track"
    ? RepeatMode.One
    : mode === "queue"
      ? RepeatMode.All
      : RepeatMode.Off;

// v5: getProgress() is synchronous. Falls back to the old calls / store.
function readPosition(TP: any): number {
  try {
    if (typeof TP.getProgress === "function") {
      const p = TP.getProgress();
      if (p && typeof p.position === "number") return p.position;
    }
    if (typeof TP.getPosition === "function") {
      const v = Number(TP.getPosition());
      if (Number.isFinite(v)) return v;
    }
  } catch {}
  return usePlayerStore.getState().position;
}

function readDuration(TP: any): number {
  try {
    if (typeof TP.getProgress === "function") {
      const p = TP.getProgress();
      if (p && typeof p.duration === "number") return p.duration;
    }
    if (typeof TP.getDuration === "function") {
      const v = Number(TP.getDuration());
      if (Number.isFinite(v)) return v;
    }
  } catch {}
  return usePlayerStore.getState().duration;
}

// ✅ FIX 2: safe sync read of TP.isPlaying()
function readIsPlaying(TP: any): boolean {
  try {
    if (typeof TP.isPlaying === "function") {
      const r = TP.isPlaying();
      // Some RNTP builds return a Promise here — detect and fall back.
      if (typeof r === "boolean") return r;
    }
  } catch {}
  return usePlayerStore.getState().isPlaying;
}

// ===========================================================================
// Module-level shared state (shared by EVERY useAudioPlayer() call)
// ===========================================================================
const USE_SKIP = true;
const PENDING_MS = 3000;

let pendingId: string | null = null;
let pendingUntil = 0;

const setPending = (id: string | number | undefined) => {
  pendingId = id != null ? String(id) : null;
  pendingUntil = Date.now() + PENDING_MS;
};

const isPending = (): boolean => {
  if (!pendingId) return false;
  if (Date.now() > pendingUntil) {
    pendingId = null;
    return false;
  }
  return true;
};

/** true => this report is stale and must be ignored */
const shouldIgnoreDetected = (id: string | undefined): boolean => {
  if (!isPending()) return false;
  if (id != null && id === pendingId) {
    pendingId = null;
    return false;
  }
  return true;
};

let playToken = 0;
let nativeQueueSig = "";
const queueSig = (songs: Song[]) => songs.map((s) => String(s.id)).join("|");

const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

const mediaItemCache = new WeakMap<object, any>();
const toMediaItems = (songs: Song[]) =>
  songs.map((song) => {
    let item = mediaItemCache.get(song);
    if (!item) {
      item = songToMediaItem(song);
      mediaItemCache.set(song, item);
    }
    return item;
  });

let instanceCounter = 0;
let ownerId: number | null = null;
const waiters = new Map<number, (isOwner: boolean) => void>();

function registerInstance(id: number, cb: (isOwner: boolean) => void) {
  waiters.set(id, cb);
  if (ownerId === null) {
    ownerId = id;
    cb(true);
  } else {
    cb(false);
  }
  return () => {
    waiters.delete(id);
    if (ownerId === id) {
      ownerId = null;
      const first = waiters.entries().next().value as
        | [number, (o: boolean) => void]
        | undefined;
      if (first) {
        ownerId = first[0];
        first[1](true);
      }
    }
  };
}

export function useAudioPlayer() {
  // ✅ FIX 1: `getSafeHooks()` now returns the SAME object identity each time
  const { useIsPlaying, useProgress, useActiveMediaItem } = getSafeHooks();

  const playingResult = useIsPlaying();
  const playing =
    typeof playingResult === "boolean" ? playingResult : playingResult.playing;

  const { position, duration } = useProgress(0.5);
  const activeTrack = useActiveMediaItem();

  const setPlaying = usePlayerStore((s) => s.setPlaying);
  const setProgress = usePlayerStore((s) => s.setProgress);
  const setQueue = usePlayerStore((s) => s.setQueue);
  const setCurrentIndex = usePlayerStore((s) => s.setCurrentIndex);

  const queue = usePlayerStore((s) => s.queue);
  const currentIndex = usePlayerStore((s) => s.currentIndex);

  // ---- owner election ----
  const idRef = useRef(0);
  if (!idRef.current) idRef.current = ++instanceCounter;
  const [isOwner, setIsOwner] = useState(false);
  useEffect(() => registerInstance(idRef.current, setIsOwner), []);

  // ---- 1. playing state sync ----
  useEffect(() => {
    if (!isOwner) return;
    if (!playing && isPending()) return;
    setPlaying(playing);
  }, [isOwner, playing, setPlaying]);

  // ---- 2. progress sync ----
  useEffect(() => {
    if (!isOwner) return;
    if (isPending()) return;
    setProgress(position, duration);
  }, [isOwner, position, duration, setProgress]);

  // ---- 3. TRACK CHANGE DETECTION (one instance only) ----
  useEffect(() => {
    if (!isOwner) return;
    if (!isTrackPlayerAvailable()) return;

    const TP = getTrackPlayer();
    if (!TP) return;

    let alive = true;
    let running = false;

    const syncTrack = async () => {
      if (!alive || running) return;
      running = true;

      try {
        const store = usePlayerStore.getState();
        const q = store.queue;
        if (q.length === 0) return;

        let activeId: string | undefined;
        let activeIndex: number | undefined;

        if (typeof TP.getActiveMediaItem === "function") {
          try {
            const item = await TP.getActiveMediaItem();
            if (item) {
              const mid = item.mediaId ?? item.id;
              if (mid != null) activeId = String(mid);
              if (typeof item.index === "number") activeIndex = item.index;
            }
          } catch {}
        }

        if (!activeId && typeof TP.getActiveTrack === "function") {
          try {
            const t = await TP.getActiveTrack();
            const mid = t?.mediaId ?? t?.id;
            if (mid != null) activeId = String(mid);
          } catch {}
        }

        if (
          activeIndex == null &&
          typeof TP.getActiveMediaItemIndex === "function"
        ) {
          try {
            const r = await TP.getActiveMediaItemIndex();
            if (typeof r === "number") activeIndex = r;
          } catch {}
        }

        if (activeIndex == null && typeof TP.getCurrentIndex === "function") {
          try {
            const r = await TP.getCurrentIndex();
            if (typeof r === "number") activeIndex = r;
          } catch {}
        }

        if (!alive) return;

        let reportedIndex = -1;
        if (activeIndex != null && activeIndex >= 0 && activeIndex < q.length) {
          reportedIndex = activeIndex;
        } else if (activeId) {
          reportedIndex = q.findIndex((s) => String(s.id) === activeId);
        }
        if (reportedIndex < 0) return;

        const reportedSongId = String(q[reportedIndex]?.id);

        if (shouldIgnoreDetected(reportedSongId)) return;

        const latest = usePlayerStore.getState();
        if (reportedIndex !== latest.currentIndex) {
          console.log(
            `[TrackDetect] index ${latest.currentIndex} → ${reportedIndex} :`,
            latest.queue[reportedIndex]?.title,
          );
          latest.setCurrentIndex(reportedIndex);
        }
      } catch {
      } finally {
        running = false;
      }
    };

    const interval = setInterval(syncTrack, 1000);
    const warmup = setTimeout(syncTrack, 300);

    const E = getTrackPlayerEnums();
    let sub: any = null;
    if (typeof TP.addEventListener === "function" && E?.Event) {
      try {
        const evName = E.Event.PlaybackActiveTrackChanged;
        if (evName) {
          sub = TP.addEventListener(evName, () => {
            syncTrack();
          });
        }
      } catch {}
    }

    return () => {
      alive = false;
      clearTimeout(warmup);
      clearInterval(interval);
      try {
        if (sub && typeof sub.remove === "function") sub.remove();
      } catch {}
    };
  }, [isOwner]);

  // ---- 4. activeTrack hook fallback ----
  useEffect(() => {
    if (!isOwner) return;
    const aid = activeTrack?.mediaId ?? activeTrack?.id;
    if (!aid) return;

    if (shouldIgnoreDetected(String(aid))) return;

    const idx = queue.findIndex((s) => String(s.id) === String(aid));
    if (idx >= 0 && idx !== currentIndex) {
      console.log("[TrackDetect:hook] →", idx, queue[idx]?.title);
      setCurrentIndex(idx);
    }
  }, [
    isOwner,
    activeTrack?.mediaId,
    activeTrack?.id,
    queue,
    currentIndex,
    setCurrentIndex,
  ]);

  // ---- 5. Safety net: auto-play next song when current ends ----
  const nextRef = useRef<() => Promise<void>>(async () => {});
  const endHandledRef = useRef<string | null>(null);
  const endTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isOwner) return;
    if (!isTrackPlayerAvailable()) return;
    if (!duration || duration <= 1) return;
    if (isPending()) return;

    const store = usePlayerStore.getState();
    const track = store.queue[store.currentIndex];
    if (!track) return;

    const key = `${store.currentIndex}:${track.id}`;

    if (position < duration - 3) {
      if (endHandledRef.current === key) endHandledRef.current = null;
      return;
    }

    if (position < duration - 0.6) return;
    if (endHandledRef.current === key) return;
    if (store.repeat === "track") return;
    endHandledRef.current = key;

    if (endTimerRef.current) clearTimeout(endTimerRef.current);
    endTimerRef.current = setTimeout(() => {
      const s = usePlayerStore.getState();
      const cur = s.queue[s.currentIndex];
      if (!cur || `${s.currentIndex}:${cur.id}` !== key) return;
      void nextRef.current();
    }, 1500);
  }, [isOwner, position, duration]);

  useEffect(() => {
    return () => {
      if (endTimerRef.current) clearTimeout(endTimerRef.current);
    };
  }, []);

  // ---- loadAndPlay ----
  const loadAndPlay = useCallback(
    async (songs: Song[], startIndex: number): Promise<void> => {
      if (!songs.length) throw new Error("Playback queue is empty.");
      if (startIndex < 0 || startIndex >= songs.length) {
        throw new Error(`Invalid song index: ${startIndex}`);
      }
      if (!songs[startIndex]?.uri) {
        throw new Error("Selected song has no audio URI.");
      }
      if (!isTrackPlayerAvailable()) {
        throw new Error("TrackPlayer native module is unavailable.");
      }

      await waitForPlayerSetup();

      const TP = getTrackPlayer();
      const token = ++playToken;

      // ✅ FIX 3: guard diagnostic logs — they fire on every play in prod
      if (__DEV__) {
        console.log("[loadAndPlay] setMediaItems:", typeof TP.setMediaItems);
        console.log("[loadAndPlay] play:", typeof TP.play);
        console.log("[loadAndPlay] pause:", typeof TP.pause);
        console.log(
          "[loadAndPlay] Song:",
          songs[startIndex]?.title,
          "URI:",
          songs[startIndex]?.uri?.slice(0, 40),
        );
      }

      try {
        if (typeof TP.setMediaItems !== "function") {
          throw new Error("RNTP V5 setMediaItems() is unavailable.");
        }

        setPending(songs[startIndex].id);
        setQueue(songs, startIndex);
        setProgress(0, songs[startIndex].duration || 0);
        setPlaying(true);
        await nextFrame();

        if (token !== playToken) return;
        await TP.setMediaItems(toMediaItems(songs), startIndex);
        nativeQueueSig = queueSig(songs);

        if (token !== playToken) return;

        await TP.play();
        if (token !== playToken) return;
        setPlaying(true);

        if (__DEV__) {
          console.log("[loadAndPlay] Playing:", songs[startIndex].title);
        }
      } catch (error) {
        if (token === playToken) {
          pendingId = null;
          setPlaying(false);
        }
        console.error("[loadAndPlay] Failed:", error);
        throw error;
      }
    },
    [setQueue, setProgress, setPlaying],
  );

  const playPause = useCallback(async () => {
    if (!isTrackPlayerAvailable()) return;
    const TP = getTrackPlayer();

    try {
      // ✅ FIX 2: use defensive readIsPlaying
      const actualPlaying = readIsPlaying(TP);

      if (actualPlaying) {
        await TP.pause();
        setPlaying(false);
      } else {
        await TP.play();
        setPlaying(true);
      }
    } catch (error) {
      console.error("[playPause] Failed:", error);
    }
  }, [setPlaying]);

  const playIndex = useCallback(
    async (targetIndex: number) => {
      if (!isTrackPlayerAvailable()) return;

      const state = usePlayerStore.getState();
      const songs = state.queue;

      if (
        targetIndex < 0 ||
        targetIndex >= songs.length ||
        !songs[targetIndex]?.uri
      ) {
        return;
      }

      await waitForPlayerSetup();

      const TP = getTrackPlayer();
      const token = ++playToken;

      try {
        setPending(songs[targetIndex].id);
        setCurrentIndex(targetIndex);
        setProgress(0, songs[targetIndex].duration || 0);
        setPlaying(true);
        await nextFrame();

        if (token !== playToken) return;
        const sig = queueSig(songs);
        let skipped = false;

        if (USE_SKIP && sig === nativeQueueSig) {
          for (const fn of ["skipToIndex", "skipTo"]) {
            if (typeof TP[fn] === "function") {
              try {
                await TP[fn](targetIndex);
                skipped = true;
                break;
              } catch {}
            }
          }
        }

        if (!skipped) {
          if (typeof TP.setMediaItems !== "function") {
            throw new Error("RNTP V5 setMediaItems() is unavailable.");
          }
          await TP.setMediaItems(toMediaItems(songs), targetIndex);
          nativeQueueSig = sig;
        }

        if (token !== playToken) return;

        await TP.play();
        if (token !== playToken) return;
        setPlaying(true);
      } catch (error) {
        if (token === playToken) {
          pendingId = null;
          setPlaying(false);
        }
        console.error("[playIndex] Failed:", error);
      }
    },
    [setCurrentIndex, setProgress, setPlaying],
  );

  const next = useCallback(async () => {
    const state = usePlayerStore.getState();
    if (state.queue.length === 0) return;
    if (state.currentIndex < state.queue.length - 1) {
      await playIndex(state.currentIndex + 1);
    } else if (state.repeat === "queue") {
      await playIndex(0);
    }
  }, [playIndex]);

  const prev = useCallback(async () => {
    if (!isTrackPlayerAvailable()) return;
    const TP = getTrackPlayer();

    try {
      if (readPosition(TP) > 3) {
        await TP.seekTo(0);
        setProgress(0, usePlayerStore.getState().duration);
        return;
      }

      const state = usePlayerStore.getState();
      if (state.currentIndex > 0) {
        await playIndex(state.currentIndex - 1);
      } else {
        await TP.seekTo(0);
      }
    } catch (error) {
      console.error("[prev] Failed:", error);
    }
  }, [playIndex, setProgress]);

  // ✅ FIX 4: assign nextRef inside an effect, not during render
  useEffect(() => {
    nextRef.current = next;
  }, [next]);

  const seek = useCallback(async (value: number) => {
    if (!isTrackPlayerAvailable()) return;
    try {
      await getTrackPlayer().seekTo(value);
    } catch (error) {
      console.error("[seek] Failed:", error);
    }
  }, []);

  const seekBy = useCallback(async (delta: number) => {
    if (!isTrackPlayerAvailable()) return;
    const TP = getTrackPlayer();

    try {
      const pos = readPosition(TP);
      const dur = readDuration(TP);
      await TP.seekTo(Math.max(0, Math.min(dur, pos + delta)));
    } catch (error) {
      console.error("[seekBy] Failed:", error);
    }
  }, []);

  const setVolume = useCallback(async (value: number) => {
    if (!isTrackPlayerAvailable()) return;
    try {
      const TP = getTrackPlayer();
      if (typeof TP.setVolume === "function") {
        await TP.setVolume(Math.max(0, Math.min(1, value)));
      }
    } catch (error) {
      console.error("[setVolume] Failed:", error);
    }
  }, []);

  const toggleShuffle = useCallback(async () => {
    const state = usePlayerStore.getState();
    const nextShuffle = !state.shuffle;
    state.setShuffle(nextShuffle);

    const songs = [...state.queue];
    const currentSong = songs[state.currentIndex];

    if (nextShuffle) {
      for (let i = songs.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [songs[i], songs[j]] = [songs[j], songs[i]];
      }
    }

    const nextIndex = Math.max(
      0,
      currentSong ? songs.findIndex((song) => song.id === currentSong.id) : 0,
    );

    setQueue(songs, nextIndex);

    if (!isTrackPlayerAvailable()) return;
    const TP = getTrackPlayer();
    try {
      if (typeof TP.setMediaItems !== "function" || songs.length === 0) return;

      const wasPlaying = usePlayerStore.getState().isPlaying;
      const pos = readPosition(TP);

      await TP.setMediaItems(toMediaItems(songs), nextIndex);
      nativeQueueSig = queueSig(songs);
      if (pos > 0 && typeof TP.seekTo === "function") await TP.seekTo(pos);
      if (wasPlaying) await TP.play();
      else if (typeof TP.pause === "function") await TP.pause();
    } catch (error) {
      console.error("[toggleShuffle] Failed to sync native queue:", error);
    }
  }, [setQueue]);

  const cycleRepeat = useCallback(async () => {
    const state = usePlayerStore.getState();
    const modes: Array<"off" | "queue" | "track"> = ["off", "queue", "track"];
    const nextMode = modes[(modes.indexOf(state.repeat) + 1) % modes.length];
    state.setRepeat(nextMode);

    if (!isTrackPlayerAvailable()) return;
    const TP = getTrackPlayer();
    try {
      if (typeof TP.setRepeatMode === "function") {
        await TP.setRepeatMode(toNativeRepeat(nextMode));
      }
    } catch (error) {
      console.error("[cycleRepeat] Failed:", error);
    }
  }, []);

  // ✅ FIX 5: only reset native player if the queue becomes EMPTY
  const filterQueue = useCallback(
    (predicate: (song: Song) => boolean) => {
      const state = usePlayerStore.getState();
      const oldQueue = state.queue;
      if (oldQueue.length === 0) return;

      const newQueue = oldQueue.filter(predicate);
      if (newQueue.length === oldQueue.length) return;

      const currentId = oldQueue[state.currentIndex]?.id;
      let nextIndex = currentId
        ? newQueue.findIndex((s) => String(s.id) === String(currentId))
        : -1;

      // The currently-playing song was filtered out.
      if (nextIndex < 0) {
        nextIndex = Math.min(state.currentIndex, newQueue.length - 1);
        if (nextIndex < 0) nextIndex = -1;

        // Only stop the native player if NOTHING remains.
        // (Previously this reset playback even when other songs were queued.)
        if (newQueue.length === 0 && isTrackPlayerAvailable()) {
          try {
            const TP = getTrackPlayer();
            TP.pause?.();
            TP.reset?.();
          } catch {}
        }
      }

      setQueue(newQueue, Math.max(0, nextIndex));
      nativeQueueSig = queueSig(newQueue);

      if (isTrackPlayerAvailable() && newQueue.length > 0) {
        try {
          const TP = getTrackPlayer();
          if (typeof TP.setMediaItems === "function") {
            void TP.setMediaItems(toMediaItems(newQueue), Math.max(0, nextIndex));
          }
        } catch {}
      }
    },
    [setQueue],
  );

  const removeFromQueue = useCallback(
    (ids: string[]) => {
      if (!ids.length) return;
      const set = new Set(ids.map(String));
      filterQueue((s) => !set.has(String(s.id)));
    },
    [filterQueue],
  );

  const removeSongs = removeFromQueue;

  // ✅ FIX 6: memoize the returned object — makes App.tsx's useEffect stable
  return useMemo(
    () => ({
      isPlaying: playing,
      position,
      duration,
      loadAndPlay,
      playPause,
      next,
      prev,
      seek,
      seekBy,
      setVolume,
      toggleShuffle,
      cycleRepeat,
      filterQueue,
      removeFromQueue,
      removeSongs,
    }),
    [
      playing,
      position,
      duration,
      loadAndPlay,
      playPause,
      next,
      prev,
      seek,
      seekBy,
      setVolume,
      toggleShuffle,
      cycleRepeat,
      filterQueue,
      removeFromQueue,
      removeSongs,
    ],
  );
}