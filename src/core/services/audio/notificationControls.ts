// src/services/audio/notificationControls.ts
import TrackPlayer, { PlayerCommand } from "@rntp/player";
import { usePlayerStore } from "../../stores/playerStore";
import { useMediaStore } from "../../stores/mediaStore";

export const CUSTOM_ACTION = {
  Favourite: "toggle-favourite",
  Shuffle: "toggle-shuffle",
} as const;

/** Sent by the patched native player when Star / Shuffle is pressed. */
export const CUSTOM_ACTION_EVENT = "event.custom-action";

export type CustomAction = {
  action: string;
  title: string;
  icon: string; // Android drawable name
};

export function buildCustomActions(
  isFavourite: boolean,
  shuffleOn: boolean,
): CustomAction[] {
  return [
    {
      action: CUSTOM_ACTION.Favourite,
      title: isFavourite ? "Remove favourite" : "Favourite",
      icon: isFavourite ? "ic_star_filled" : "ic_star_outline",
    },
    {
      action: CUSTOM_ACTION.Shuffle,
      title: shuffleOn ? "Shuffle on" : "Shuffle off",
      icon: shuffleOn ? "ic_shuffle_on" : "ic_shuffle_off",
    },
  ];
}

/**
 * ID of the song the native player is on. The JS store can lag behind
 * while the screen is locked, so the native value wins.
 */
export function getActiveSongId(): string | undefined {
  try {
    const id = TrackPlayer.getActiveMediaItem()?.mediaId;
    if (id != null) return String(id);
  } catch {}
  const track = usePlayerStore.getState().currentTrack;
  return track ? String(track.id) : undefined;
}

/**
 * THE ONLY place that sets notification / lock-screen commands.
 * Safe to call repeatedly.
 */
export async function applyNotificationCommands(): Promise<void> {
  const { shuffle } = usePlayerStore.getState();
  const { favoritesSong } = useMediaStore.getState();
  const id = getActiveSongId();
  const isFav = id ? !!favoritesSong[id] : false;

  const commands = {
    capabilities: [
      PlayerCommand.PlayPause,
      PlayerCommand.Next,
      PlayerCommand.Previous,
      PlayerCommand.Seek,
    ],
    // Added by patches/@rntp+player+5.13.0.patch
    customActions: buildCustomActions(isFav, shuffle),
  };

  try {
    TrackPlayer.setCommands(commands);
  } catch (err: any) {
    console.warn("[RNTP] setCommands failed:", err?.message ?? err);
  }
}

export function refreshNotificationIcons(): void {}
