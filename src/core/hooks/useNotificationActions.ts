// src/hooks/useNotificationActions.ts
// Keeps the notification icons in step with changes made inside the app.
// Button presses are handled in services/audio/notificationActions.ts.
import { useEffect } from "react";
import { AppState } from "react-native";
import { usePlayerStore } from "../stores/playerStore";
import { useMediaStore } from "../stores/mediaStore";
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

    return () => {
      if (timer) clearTimeout(timer);
      retries.forEach(clearTimeout);
      unsubPlayer();
      unsubMedia();
      appSub.remove();
    };
  }, []);
}