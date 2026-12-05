// src/services/audio/notificationControls.ts
import TrackPlayer, { PlayerCommand } from "@rntp/player";
import { usePlayerStore } from "../../stores/playerStore";
import { useMediaStore } from "../../stores/mediaStore";

export const CUSTOM_ACTION = {
  Favourite: "toggle-favourite",
  Shuffle: "toggle-shuffle",
} as const;

export type CustomAction = {
  action: string;
  title: string;
  icon: string; // Android drawable name
};

const PC: Record<string, any> = (PlayerCommand as any) ?? {};

/** Find a command by exact names first, then by regex on the key. */
function findCommand(names: string[], pattern?: RegExp): any {
  for (const n of names) if (PC[n] !== undefined) return PC[n];
  if (pattern) {
    const key = Object.keys(PC).find((k) => pattern.test(k));
    if (key) return PC[key];
  }
  return undefined;
}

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

function readState() {
  const { currentTrack, shuffle } = usePlayerStore.getState();
  const { favoritesSong } = useMediaStore.getState();
  const isFav = currentTrack ? !!favoritesSong[String(currentTrack.id)] : false;
  return { isFav, shuffle };
}

let loggedKeys = false;

/**
 * THE ONLY place that sets notification / lock-screen commands.
 * Safe to call repeatedly.
 */
export async function applyNotificationCommands(): Promise<void> {
  const TP: any = TrackPlayer;
  if (typeof TP.setCommands !== "function") {
    console.log("[RNTP] setCommands is NOT available");
    return;
  }

  if (!loggedKeys) {
    loggedKeys = true;
    console.log("[RNTP] PlayerCommand keys:", Object.keys(PC).join(", "));
  }

  const { isFav, shuffle } = readState();

  // Basic buttons only. No system shuffle command, so shuffle is
  // always sent as a custom button (star + shuffle after next).
  const capabilities = [
    findCommand(["PlayPause"], /play/i),
    findCommand(["Next", "SkipToNext"], /next/i),
    findCommand(["Previous", "SkipToPrevious"], /prev/i),
    findCommand(["Seek", "SeekTo"], /seek/i),
  ].filter((c) => c !== undefined);

  const customActions = buildCustomActions(isFav, shuffle);

  try {
    await TP.setCommands({ capabilities, customActions });
    console.log("[RNTP] setCommands OK", JSON.stringify(customActions));
  } catch (err: any) {
    // No silent fallback. Show the real error so we can see what failed.
    console.log("[RNTP] setCommands FAILED:", err?.message ?? err);
  }
}

export function refreshNotificationIcons(): void {}