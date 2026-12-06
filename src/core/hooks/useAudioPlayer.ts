// src/hooks/useAudioPlayer.ts
import { useCallback, useEffect, useMemo, useRef } from "react";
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

const toNativeRepeat = (mode: "off" | "queue" | "track" | "one"): number =>
  mode === "track" || mode === "one" ? 1 : mode === "queue" ? 2 : 0;

async function readPosition(TP: any): Promise<number> {
  try {
    if (typeof TP.getProgress === "function") {
      const p = await TP.getProgress();
      if (p && typeof p.position === "number") return p.position;
    }
  } catch {}
  return usePlayerStore.getState().position;
}

async function readDuration(TP: any): Promise<number> {
  try {
    if (typeof TP.getProgress === "function") {
      const p = await TP.getProgress();
      if (p && typeof p.duration === "number") return p.duration;
    }
  } catch {}
  return usePlayerStore.getState().duration;
}

function readIsPlaying(TP: any): boolean {
  try {
    if (typeof TP.isPlaying === "function") {
      const r = TP.isPlaying();
      if (typeof r === "boolean") return r;
    }
  } catch {}
  return usePlayerStore.getState().isPlaying;
}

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

// Queue order from before shuffle was switched on.
let originalOrder: Song[] | null = null;

function shuffled(songs: Song[]): Song[] {
  const out = [...songs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Turns random play on / off without restarting the current song.
 * Used by the in-app button and the notification button.
 */
export function toggleShuffleQueue(): void {
  const state = usePlayerStore.getState();
  const nextShuffle = !state.shuffle;
  state.setShuffle(nextShuffle);

  const { queue } = state;
  if (queue.length === 0) return;

  const TP = isTrackPlayerAvailable() ? getTrackPlayer() : null;
  let activeId: string | undefined;
  try {
    const mid = TP?.getActiveMediaItem?.()?.mediaId;
    if (mid != null) activeId = String(mid);
  } catch {}

  // The native song wins: the store can lag while the screen is locked.
  const current =
    queue.find((s) => String(s.id) === activeId) ?? queue[state.currentIndex];
  if (!current) return;

  let songs: Song[];
  if (nextShuffle) {
    originalOrder = queue;
    // Current song first, everything else in random order after it.
    songs = [current, ...shuffled(queue.filter((s) => s !== current))];
  } else {
    const original = originalOrder ?? queue;
    const inQueue = new Set(queue.map((s) => String(s.id)));
    const known = new Set(original.map((s) => String(s.id)));
    songs = [
      ...original.filter((s) => inQueue.has(String(s.id))),
      ...queue.filter((s) => !known.has(String(s.id))), // added while shuffled
    ];
    originalOrder = null;
  }

  const nextIndex = Math.max(
    0,
    songs.findIndex((s) => String(s.id) === String(current.id)),
  );

  setPending(current.id);
  state.setQueue(songs, nextIndex);

  if (!TP) return;
  try {
    const nativeLength = TP.getQueue().length;
    const nativeIndex = TP.getActiveMediaItemIndex();
    if (activeId !== String(current.id) || nativeIndex == null) return;

    // Replace only the songs around the current one, so audio keeps playing.
    if (nativeIndex + 1 < nativeLength) {
      TP.removeMediaItems(nativeIndex + 1, nativeLength);
    }
    if (nativeIndex > 0) TP.removeMediaItems(0, nativeIndex);

    const before = songs.slice(0, nextIndex);
    const after = songs.slice(nextIndex + 1);
    if (before.length) TP.insertMediaItems(0, toMediaItems(before));
    if (after.length) TP.addMediaItems(toMediaItems(after));
    nativeQueueSig = queueSig(songs);
  } catch (error) {
    nativeQueueSig = ""; // forces a full reload on the next song change
    console.error("[toggleShuffle] Failed to sync native queue:", error);
  }
}

export function useAudioPlayer() {
  const setPlaying = usePlayerStore((s) => s.setPlaying);
  const setProgress = usePlayerStore((s) => s.setProgress);
  const setQueue = usePlayerStore((s) => s.setQueue);
  const setCurrentIndex = usePlayerStore((s) => s.setCurrentIndex);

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

      try {
        if (typeof TP.setMediaItems !== "function") {
          throw new Error("RNTP V5 setMediaItems() is unavailable.");
        }

        // With shuffle on, play the tapped song first, then the rest randomly.
        originalOrder = null;
        if (usePlayerStore.getState().shuffle) {
          originalOrder = songs;
          const first = songs[startIndex];
          songs = [first, ...shuffled(songs.filter((_, i) => i !== startIndex))];
          startIndex = 0;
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

      if (targetIndex < 0 || targetIndex >= songs.length || !songs[targetIndex]?.uri) return;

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

  const next = useCallback(
    async (auto = false) => {
      const state = usePlayerStore.getState();
      if (state.queue.length === 0) return;

      if (auto && (state.repeat === "one" || state.repeat === "track")) {
        if (!isTrackPlayerAvailable()) return;
        try {
          const TP = getTrackPlayer();
          await TP.seekTo(0);
          if (typeof TP.play === "function") await TP.play();
        } catch (e) {
          console.error("[next:auto] repeat-one failed:", e);
        }
        return;
      }

      if (state.currentIndex < state.queue.length - 1) {
        await playIndex(state.currentIndex + 1);
      } else if (state.repeat === "queue") {
        await playIndex(0);
      }
    },
    [playIndex],
  );

  const prev = useCallback(async () => {
    if (!isTrackPlayerAvailable()) return;
    const TP = getTrackPlayer();

    try {
      if ((await readPosition(TP)) > 3) {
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
      const pos = await readPosition(TP);
      const dur = await readDuration(TP);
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
    toggleShuffleQueue();
  }, []);

  const cycleRepeat = useCallback(async () => {
    const state = usePlayerStore.getState();
    const modes: Array<"off" | "queue" | "track" | "one"> = ["off", "queue", "track", "one"];
    const idx = modes.indexOf(state.repeat);
    const nextMode = modes[(idx + 1) % modes.length];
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

  const filterQueue = useCallback(
    (predicate: (song: Song) => boolean) => {
      const state = usePlayerStore.getState();
      const oldQueue = state.queue;
      if (oldQueue.length === 0) return;

      const newQueue = oldQueue.filter(predicate);
      if (newQueue.length === oldQueue.length) return;

      const currentId = oldQueue[state.currentIndex]?.id;
      let nextIndex = currentId ? newQueue.findIndex((s) => String(s.id) === String(currentId)) : -1;

      if (nextIndex < 0) {
        nextIndex = Math.min(state.currentIndex, newQueue.length - 1);
        if (nextIndex < 0) nextIndex = -1;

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

  return useMemo(
    () => ({
      loadAndPlay, playPause, next, prev, seek, seekBy, setVolume, toggleShuffle, cycleRepeat, filterQueue, removeFromQueue, removeSongs,
    }),
    [
      loadAndPlay, playPause, next, prev, seek, seekBy, setVolume, toggleShuffle, cycleRepeat, filterQueue, removeFromQueue, removeSongs,
    ],
  );
}

function usePlaybackSync() {
  const { next } = useAudioPlayer();
  const { useIsPlaying, useProgress, useActiveMediaItem } = getSafeHooks();

  const playingResult = useIsPlaying();
  const playing = typeof playingResult === "boolean" ? playingResult : playingResult.playing;

  const { position, duration } = useProgress(500);
  const activeTrack = useActiveMediaItem();

  const setPlaying = usePlayerStore((s) => s.setPlaying);
  const setProgress = usePlayerStore((s) => s.setProgress);
  const setCurrentIndex = usePlayerStore((s) => s.setCurrentIndex);
  const queue = usePlayerStore((s) => s.queue);
  const currentIndex = usePlayerStore((s) => s.currentIndex);

  useEffect(() => {
    if (!playing && isPending()) return;
    setPlaying(playing);
  }, [playing, setPlaying]);

  useEffect(() => {
    if (isPending()) return;
    setProgress(position, duration);
  }, [position, duration, setProgress]);

  useEffect(() => {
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

        if (activeIndex == null && typeof TP.getActiveMediaItemIndex === "function") {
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
          latest.setCurrentIndex(reportedIndex);
        }
      } catch {} finally {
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
          sub = TP.addEventListener(evName, () => syncTrack());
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
  }, []);

  useEffect(() => {
    const aid = activeTrack?.mediaId ?? activeTrack?.id;
    if (!aid) return;
    if (shouldIgnoreDetected(String(aid))) return;
    const idx = queue.findIndex((s) => String(s.id) === String(aid));
    if (idx >= 0 && idx !== currentIndex) {
      setCurrentIndex(idx);
    }
  }, [activeTrack?.mediaId, activeTrack?.id, queue, currentIndex, setCurrentIndex]);

  const nextRef = useRef(next);
  useEffect(() => { nextRef.current = next; }, [next]);
  const endHandledRef = useRef<string | null>(null);
  const endTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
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
    endHandledRef.current = key;

    if (endTimerRef.current) clearTimeout(endTimerRef.current);
    endTimerRef.current = setTimeout(async () => {
      const s = usePlayerStore.getState();
      const cur = s.queue[s.currentIndex];
      if (!cur || `${s.currentIndex}:${cur.id}` !== key) return;

      if (s.repeat === "one" || s.repeat === "track") {
        if (!isTrackPlayerAvailable()) return;
        try {
          const TP = getTrackPlayer();
          await TP.seekTo(0);
          if (typeof TP.play === "function") await TP.play();
        } catch (e) {
          console.error("[auto-end] repeat-one failed:", e);
        }
        return;
      }

      void nextRef.current(true);
    }, 1500);
  }, [position, duration]);

  useEffect(() => {
    return () => {
      if (endTimerRef.current) clearTimeout(endTimerRef.current);
    };
  }, []);
}

export function PlaybackSync() {
  usePlaybackSync();
  return null;
}
