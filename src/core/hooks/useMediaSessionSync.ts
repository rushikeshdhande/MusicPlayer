// src/hooks/useMediaSessionSync.ts
import { useEffect } from 'react';
import TrackPlayer from '@rntp/player';
import { usePlayerStore } from '../stores/playerStore';
import { toArtworkUri } from '../services/audio/mediaItem';

export function useMediaSessionSync() {
  useEffect(() => {
    let lastKey = '';

    const push = () => {
      const { currentTrack } = usePlayerStore.getState();
      if (!currentTrack) return;

      const art = toArtworkUri(
        (currentTrack as any).artwork ?? currentTrack.albumArt,
      );
      const key = [
        currentTrack.id,
        art ?? '',
        currentTrack.title,
        currentTrack.artist,
        currentTrack.album,
      ].join('|');
      if (key === lastKey) return;

      try {
        const id = String(currentTrack.id);
        const queue = TrackPlayer.getQueue();
        if (!Array.isArray(queue) || queue.length === 0) return;

        // ✅ FIX: match by mediaId OR fall back to the current index.
        let idx = queue.findIndex((m: any) => String(m.mediaId) === id);

        // Fallback: if the active track id isn't in the native queue yet
        // (race on cold start), use the store's current index as a hint.
        if (idx < 0) {
          const storeIdx = usePlayerStore.getState().currentIndex;
          if (
            storeIdx >= 0 &&
            storeIdx < queue.length &&
            queue[storeIdx]
          ) {
            // Verify the fallback index actually points to our track.
            const candidate = queue[storeIdx];
            if (
              String(candidate.mediaId) === id ||
              candidate.title === currentTrack.title
            ) {
              idx = storeIdx;
            }
          }
        }

        if (idx < 0) return; // native queue truly not ready; interval retries

        TrackPlayer.updateMetadata(idx, {
          title: currentTrack.title || 'Untitled',
          artist: currentTrack.artist || 'Various Artists',
          albumTitle: currentTrack.album || 'Untitled Album',
          artworkUrl: art,
        });
        lastKey = key;
      } catch {}
    };

    push();

    // React to any player store change (track, play state, progress).
    const unsub = usePlayerStore.subscribe(push);

    // Fast retry for the first few seconds (cold start race),
    // then slow down to a steady 1.5s heartbeat for artwork landing late.
    const fastTimers = [
      setTimeout(push, 100),
      setTimeout(push, 300),
      setTimeout(push, 600),
    ];
    const timer = setInterval(push, 1500);

    return () => {
      unsub();
      clearInterval(timer);
      fastTimers.forEach(clearTimeout);
    };
  }, []);
}