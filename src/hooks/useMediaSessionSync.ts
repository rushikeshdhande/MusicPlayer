// src/hooks/useMediaSessionSync.ts
import { useEffect } from "react";
import TrackPlayer from "@rntp/player";
import { usePlayerStore } from "../store/playerStore";
import { toArtworkUri } from "../services/audio/mediaItem";

export function useMediaSessionSync() {
  useEffect(() => {
    let lastKey = "";
    let pending = false;

    const push = () => {
      if (pending) return;
      pending = true;

      // Coalesce bursts of store updates into one native update.
      setTimeout(() => {
        pending = false;

        const { currentTrack } = usePlayerStore.getState();
        if (!currentTrack) return;

        const art = toArtworkUri(
          (currentTrack as any).artwork ?? currentTrack.albumArt,
        );

        const key = [
          currentTrack.id,
          art ?? "",
          currentTrack.title,
          currentTrack.artist,
          currentTrack.album,
        ].join("|");

        if (key === lastKey) return;

        try {
          const id = String(currentTrack.id);
          const queue = TrackPlayer.getQueue();
          if (!Array.isArray(queue) || queue.length === 0) return;

          let idx = queue.findIndex((m: any) => String(m.mediaId) === id);

          if (idx < 0) {
            const storeIdx = usePlayerStore.getState().currentIndex;
            const candidate = queue[storeIdx];
            if (
              storeIdx >= 0 &&
              candidate &&
              (String(candidate.mediaId) === id ||
                candidate.title === currentTrack.title)
            ) {
              idx = storeIdx;
            }
          }

          if (idx < 0) return;
console.log("[NOTIFICATION ART DEBUG]", {
  trackId: currentTrack.id,
  artwork: (currentTrack as any).artwork,
  albumArt: currentTrack.albumArt,
  resolvedArtwork: art,
  queueArtwork: queue[idx]?.artworkUrl,
});
          TrackPlayer.updateMetadata(idx, {
            title: currentTrack.title || "Untitled",
            artist: currentTrack.artist || "Various Artists",
            albumTitle: currentTrack.album || "Untitled Album",
            artworkUrl: art,
          });

          lastKey = key;
        } catch {}
      }, 100);
    };

    push();

    const unsub = usePlayerStore.subscribe((state, previous) => {
      const current = state.currentTrack;
      const prior = previous?.currentTrack;

      if (
        current?.id !== prior?.id ||
        current?.title !== prior?.title ||
        current?.artist !== prior?.artist ||
        current?.album !== prior?.album ||
        ((current as any)?.artwork ?? current?.albumArt) !==
          ((prior as any)?.artwork ?? prior?.albumArt)
      ) {
        push();
      }
    });

    // One bounded cold-start retry; no recurring heartbeat.
    const retry = setTimeout(push, 600);

    return () => {
      unsub();
      clearTimeout(retry);
    };
  }, []);
}