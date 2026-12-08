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

const MUSIC_API = "https://rushikeshdhande.in/api/music";

function isValidVideo(video: unknown): video is MusicVideo {
  if (!video || typeof video !== "object") return false;
  const v = video as Partial<MusicVideo>;

  return (
    typeof v.id === "string" &&
    v.id.trim() !== "" &&
    typeof v.title === "string" &&
    v.title.trim() !== "" &&
    typeof v.artist === "string" &&
    typeof v.url === "string" &&
    v.url.trim() !== "" &&
    typeof v.thumbnail === "string" &&
    typeof v.addedAt === "number" &&
    v.addedAt > 0
  );
}

export async function refreshMusicVideos(): Promise<boolean> {
  try {
    const response = await fetch(`${MUSIC_API}/videos`);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const result = await response.json();

    if (result?.success !== true || !Array.isArray(result.data)) {
      throw new Error("Invalid videos API response");
    }

    const videos = result.data as MusicVideo[];

    // Skip placeholder / malformed records instead of failing the whole batch.
    const validVideos = videos.filter(isValidVideo);

    MUSIC_VIDEOS.splice(0, MUSIC_VIDEOS.length, ...validVideos);

    notifyCatalogChanged();

    console.log(
      `[Music API] ${MUSIC_VIDEOS.length} videos loaded ` +
        `(skipped ${videos.length - validVideos.length} placeholder/invalid)`
    );

    return true;
  } catch (error) {
    console.warn("[Music API] Video refresh failed:", error);
    return false;
  }
}