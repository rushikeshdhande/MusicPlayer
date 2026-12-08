// src/hooks/useNotificationActions.ts
import { useEffect } from "react";
import { AppState } from "react-native";
import { usePlayerStore } from "../store/playerStore";
import { useMediaStore } from "../store/mediaStore";
import { applyNotificationCommands } from "../services/audio/notificationControls";

export function useNotificationActions() {
  useEffect(() => {
    let lastKey = "";
    let timer: ReturnType<typeof setTimeout> | null = null;

    const sync = (force = false) => {
      const { currentTrack, shuffle } = usePlayerStore.getState();
      const { favoritesSong } = useMediaStore.getState();
      const isFav = currentTrack
        ? !!favoritesSong[String(currentTrack.id)]
        : false;

      const key = `${currentTrack?.id ?? ""}|${isFav}|${shuffle}`;
      if (!force && key === lastKey) return;
      lastKey = key;

      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void applyNotificationCommands();
      }, 150);
    };

    sync(true);

    const retries = [500, 2000].map((ms) =>
      setTimeout(() => sync(true), ms),
    );

    const unsubPlayer = usePlayerStore.subscribe((state, previous) => {
      if (
        state.currentTrack?.id !== previous?.currentTrack?.id ||
        state.shuffle !== previous?.shuffle
      ) {
        sync();
      }
    });

    const unsubMedia = useMediaStore.subscribe((state, previous) => {
      const id = usePlayerStore.getState().currentTrack?.id;
      if (!id) return;
      if (
        !!state.favoritesSong[id] !== !!previous?.favoritesSong[id]
      ) {
        sync();
      }
    });

    const appSub = AppState.addEventListener("change", (status) => {
      if (status === "active") sync(true);
    });

    return () => {
      if (timer) clearTimeout(timer);
      retries.forEach(clearTimeout);
      unsubPlayer();
      unsubMedia();
      appSub.remove();
    };
  }, []);
}