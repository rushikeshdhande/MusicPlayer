
import { notifyCatalogChanged } from "../services/api/catalogEvents";

export type MusicVideo = {
  id: string;
  title: string;
  artist: string;
  url: string;
  thumbnail: string;
  addedAt: number;
};

export const MUSIC_VIDEOS: MusicVideo[] = [];

const MUSIC_API = "https://rushicdhande.vercel.app/api/music";

export async function refreshMusicVideos(): Promise<boolean> {
  try {
    const response = await fetch(`${MUSIC_API}/videos`);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const result = await response.json();

    if (
      result?.success !== true ||
      !Array.isArray(result.data)
    ) {
      throw new Error("Invalid videos API response");
    }

    const videos = result.data as MusicVideo[];

    // Validate API data before updating the catalog.
    const validVideos = videos.every(
      (video) =>
        video &&
        typeof video.id === "string" &&
        typeof video.title === "string" &&
        typeof video.artist === "string" &&
        typeof video.url === "string" &&
        typeof video.thumbnail === "string" &&
        typeof video.addedAt === "number"
    );

    if (!validVideos) {
      throw new Error("Invalid video fields in API response");
    }

    MUSIC_VIDEOS.splice(
      0,
      MUSIC_VIDEOS.length,
      ...videos
    );

    notifyCatalogChanged();

    console.log(
      `[Music API] ${MUSIC_VIDEOS.length} videos loaded`
    );

    return true;
  } catch (error) {
    console.warn("[Music API] Video refresh failed:", error);
    return false;
  }
}
