// src/hooks/useNotificationActions.ts
import { useEffect } from "react";
import { AppState } from "react-native";
import TrackPlayer, { Event } from "@rntp/player";
import { usePlayerStore } from "../stores/playerStore";
import { useMediaStore } from "../stores/mediaStore";
import {
  applyNotificationCommands,
  CUSTOM_ACTION,
} from "../services/audio/notificationControls";

const EV: Record<string, any> = (Event as any) ?? {};
const TP: any = TrackPlayer;

// Subscribe safely: never throws if the event name doesn't exist in v5
const listen = (name: any, cb: (e?: any) => void) => {
  try {
    if (!name || typeof TP.addEventListener !== "function") return null;
    return TP.addEventListener(name, cb);
  } catch {
    return null;
  }
};

export function useNotificationActions() {
  useEffect(() => {
    let lastKey = "";
    let timer: ReturnType<typeof setTimeout> | null = null;

    if (__DEV__) {
      console.log("[RNTP] Event keys:", Object.keys(EV).join(", "));
    }

    const sync = (force = false) => {
      const { currentTrack, shuffle, isPlaying } = usePlayerStore.getState();
      const { favoritesSong } = useMediaStore.getState();
      const isFav = currentTrack
        ? !!favoritesSong[String(currentTrack.id)]
        : false;

      const key = `${currentTrack?.id ?? ""}|${isFav}|${shuffle}|${isPlaying}`;
      if (!force && key === lastKey) return;
      lastKey = key;

      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void applyNotificationCommands();
      }, 80);
    };

    sync(true);
    const retries = [400, 1200, 3000].map((ms) =>
      setTimeout(() => sync(true), ms),
    );

    const unsubPlayer = usePlayerStore.subscribe(() => sync());
    const unsubMedia = useMediaStore.subscribe(() => sync());
    const appSub = AppState.addEventListener("change", (s) => {
      if (s === "active") sync(true);
    });

    const subs: any[] = [];

    // Shuffle: subscribe to every Event key that contains "shuffle"
    const onShuffle = () => {
      usePlayerStore.getState().toggleShuffle();
      const next = usePlayerStore.getState().shuffle;
      try {
        const r = TP.setShuffleEnabled?.(next);
        r?.catch?.(() => {});
      } catch {}
      sync(true);
    };
    Object.keys(EV)
      .filter((k) => /shuffle/i.test(k))
      .forEach((k) => subs.push(listen(EV[k], onShuffle)));

    // Play / Pause from the notification
    subs.push(
      listen(EV.RemotePlay, () => usePlayerStore.getState().setPlaying(true)),
    );
    subs.push(
      listen(EV.RemotePause, () => usePlayerStore.getState().setPlaying(false)),
    );

    // Custom star button
    subs.push(
      listen("remote-custom-action", (e: { action: string }) => {
        if (e?.action === CUSTOM_ACTION.Favourite) {
          const t = usePlayerStore.getState().currentTrack;
          if (t) useMediaStore.getState().toggleSongFavorite(String(t.id));
          sync(true);
        }
      }),
    );

    return () => {
      if (timer) clearTimeout(timer);
      retries.forEach(clearTimeout);
      unsubPlayer();
      unsubMedia();
      appSub.remove();
      subs.forEach((s) => s?.remove?.());
    };
  }, []);
}