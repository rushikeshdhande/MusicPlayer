// src/hooks/useMediaScanner.ts
import { useCallback } from "react";
import { useMediaStore } from "../store/mediaStore";
import { scanAudio } from "../services/mediaScanner/audioScanner";
import { mediaDatabase } from "../services/mediaScanner/mediaDatabase";
import { REMOTE_ALBUMS } from "../services/api/remoteAlbums";
import type { Song } from "../types";

// ── Module-level guard: at most ONE native scan at a time ──────────────────
let inflight: Promise<number> | null = null;

// Convert a RemoteSong (loose shape) → Song (strict shape)
function remoteToSong(r: any): Song {
  return {
    id: String(r.id),
    uri: String(r.uri),
    title: String(r.title ?? "Unknown Song"),
    artist: String(r.artist ?? "Various Artists"),
    album: String(r.album ?? "Untitled Album"),
    albumArt: r.albumArt ?? r.artwork ?? null,
    duration: Number(r.duration) || 0,
    fileName: "",
    fileSize: 0,
    dateAdded: Number(r.dateAdded) || Date.now(),
    dateModified: Number(r.dateModified) || Date.now(),
    isFavorite: !!r.isFavorite,
  };
}

async function runScan(): Promise<number> {
  if (inflight) return inflight;

  inflight = (async () => {
    // console.log("[DEBUG] scanAll() CALLED");
    const scannedSongs = await scanAudio();
    // console.log("[DEBUG] Songs returned:", scannedSongs.length);

    const favorites = useMediaStore.getState().favoritesSong;

    // 1. Remote songs converted to the Song shape
    const remoteSongs: Song[] = REMOTE_ALBUMS.flatMap((alb) =>
      alb.songs.map(remoteToSong),
    );
    const scannedIds = new Set(scannedSongs.map((s) => s.id));

    // 2. Keep remote songs the scanner did NOT find
    const keepRemote = remoteSongs.filter((s) => !scannedIds.has(s.id));

    // 3. Merge and apply favorites
    const merged: Song[] = [...scannedSongs, ...keepRemote].map((s) => ({
      ...s,
      isFavorite: !!favorites[s.id],
    }));

    console.log(
      "[DEBUG] Merged:",
      merged.length,
      "= scanned",
      scannedSongs.length,
      "+ remote",
      keepRemote.length,
    );

    useMediaStore.getState().setSongs(merged);
    await mediaDatabase.saveSongIds(merged.map((s) => s.id));
    return merged.length;
  })();

  try {
    return await inflight;
  } finally {
    inflight = null;
  }
}

export function useMediaScanner() {
  const scanAll = useCallback(() => runScan(), []);
  const scanEverything = useCallback(() => runScan(), []);
  return { scanAll, scanEverything };
}