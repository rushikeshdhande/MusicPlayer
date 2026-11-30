
import { Share } from "react-native";

const SHARE_BASE = "https://music-rushi.vercel.app";

export function slugify(s: string): string {
  return String(s || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function songShareUrl(song: {
  id: string;
  numericId?: string;
  title: string;
}): string {
  const slug = slugify(song.title) || "song";
  const id = encodeURIComponent(String(song.numericId ?? song.id ?? ""));
  return `${SHARE_BASE}/in/song/${slug}/${id}`;
}

export function albumShareUrl(album: {
  id?: string;
  numericId?: string;
  name: string;
}): string {
  const slug = slugify(album.name) || "album";
  const rawId = album.numericId ?? album.id ?? slug; // never empty
  const id = encodeURIComponent(String(rawId));
  return `${SHARE_BASE}/in/album/${slug}/${id}`;
}

// Music Video URL


export function musicVideoShareUrl(video: {
  id: string;
  addedAt?: number;
  title: string;
}): string {
  const slug = slugify(video.title) || "music-video";
  const id = encodeURIComponent(
    String(video.addedAt ?? video.id),
  );

  return `${SHARE_BASE}/in/music-video/${slug}/${id}`;
}




export async function shareSong(song: any): Promise<void> {
  if (!song) return;

  const url = songShareUrl(song);

  try {
    await Share.share({
      message: url,
      url,
    });
  } catch (e) {
    console.warn("[share] failed:", e);
  }
}



export async function shareAlbum(album: any): Promise<void> {
  if (!album) return;

  const url = albumShareUrl(album);

  try {
    await Share.share({
      message: url,
      url,
    });
  } catch (e) {
    console.warn("[share] failed:", e);
  }
}


export async function shareMusicVideo(video: any): Promise<void> {
  if (!video) return;

  const url = musicVideoShareUrl(video);
  const title = video.title || "Watch this music video";
  const message = `🎬 ${title}\nBy ${video.artist || "Various Artists"}\n\nWatch: ${url}`;

  try {
    await Share.share({ title, message, url });
  } catch (e) {
    console.warn("[share] Music video sharing failed:", e);
  }
}
