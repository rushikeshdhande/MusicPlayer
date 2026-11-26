import type { RadioStation } from "./radioApi";
import { useRadioStore } from "../../stores/radioStore";
import { usePlayerStore } from "../../stores/playerStore";
import { useVideoStore } from "../../stores/videoStore";
import { getTrackPlayer } from "../audio/trackPlayerSafe";
import { waitForPlayerSetup } from "../audio/playerSetup";

const streamUrl = (s: RadioStation) => s.url_resolved || s.url;

export async function startRadioStation(station: RadioStation): Promise<void> {
  await waitForPlayerSetup();
  const TP = getTrackPlayer();

  // stop any video
  try {
    if (useVideoStore.getState().current) useVideoStore.getState().close();
  } catch {}

  useRadioStore
    .getState()
    .setStation(station, usePlayerStore.getState().queue);

  await TP.setMediaItems(
    [
      {
        mediaId: `radio:${station.stationuuid}`,
        url: streamUrl(station),
        title: station.name,
        artist: radioSubtitle(station),
        albumTitle: "Live Radio",
        artworkUrl: station.favicon || undefined,
        duration: 0,
      },
    ],
    0,
  );
  await TP.play();
  usePlayerStore.getState().setPlaying(true);
}

export async function pauseRadio(): Promise<void> {
  try {
    await getTrackPlayer().pause();
  } catch {}
  usePlayerStore.getState().setPlaying(false);
}

export async function stopRadio(): Promise<void> {
  await pauseRadio();
  useRadioStore.getState().clear();
}

export async function toggleRadioPlayback(): Promise<void> {
  const TP = getTrackPlayer();
  const playing = usePlayerStore.getState().isPlaying;
  if (playing) {
    await TP.pause();
    usePlayerStore.getState().setPlaying(false);
  } else {
    await TP.play();
    usePlayerStore.getState().setPlaying(true);
  }
}

export function isRadioPlaying(): boolean {
  return usePlayerStore.getState().isPlaying && !!useRadioStore.getState().station;
}

export function radioSubtitle(station: RadioStation | null): string {
  if (!station) return "Live Radio";
  const tag = (station.tags ?? "").split(",")[0]?.trim();
  return station.language || tag || "Live Radio";
}

export function radioStationToSong(station: RadioStation): any {
  return {
    id: `radio:${station.stationuuid}`,
    title: station.name,
    artist: radioSubtitle(station),
    album: "Live Radio",
    artwork: station.favicon || null,
    uri: streamUrl(station),
    isRadio: true,
  };
}