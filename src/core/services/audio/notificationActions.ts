// src/services/audio/notificationActions.ts
// Handles the Star / Shuffle buttons. Registered from index.js so it keeps
// working when the screen is locked or the UI is closed.
import TrackPlayer, { Event } from "@rntp/player";
import { useMediaStore } from "../../stores/mediaStore";
import { toggleShuffleQueue } from "../../hooks/useAudioPlayer";
import {
  applyNotificationCommands,
  CUSTOM_ACTION,
  CUSTOM_ACTION_EVENT,
  getActiveSongId,
} from "./notificationControls";

let subscriptions: Array<{ remove: () => void }> = [];

export function registerNotificationActions(): void {
  subscriptions.forEach((s) => s.remove());

  subscriptions = [
    TrackPlayer.addEventListener(
      CUSTOM_ACTION_EVENT as any,
      async (e: any) => {
        if (e?.action === CUSTOM_ACTION.Favourite) {
          const id = getActiveSongId();
          if (id) useMediaStore.getState().toggleSongFavorite(id);
        } else if (e?.action === CUSTOM_ACTION.Shuffle) {
          toggleShuffleQueue();
        }
        await applyNotificationCommands();
      },
    ),
    // Keep the star correct when the song changes in the background.
    TrackPlayer.addEventListener(Event.MediaItemTransition, () =>
      applyNotificationCommands(),
    ),
  ];
}
