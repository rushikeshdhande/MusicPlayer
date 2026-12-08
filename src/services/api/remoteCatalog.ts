import {
  REMOTE_ALBUMS,
  ALL_SONGS,
  type RemoteAlbum,
} from "./remoteAlbums";
import { notifyCatalogChanged } from "./catalogEvents";
import { useSettingsStore } from "../../store/settingsStore";

const MUSIC_API = "https://rushikeshdhande.in/api/music";
let inFlight: Promise<boolean> | null = null;
let loadedOnce = false;

export async function refreshRemoteAlbums(): Promise<boolean> {
  const isRemoteEnabled = useSettingsStore.getState().remoteSongsEnabled;
  if (!isRemoteEnabled) {
    console.log("[Music API] Remote songs disabled. Skipping fetch.");
    return false;
  }

  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const response = await fetch(`${MUSIC_API}/albums`, {
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const result = await response.json();
      if (result?.success !== true || !Array.isArray(result.data)) {
        throw new Error("Invalid albums API response");
      }

      const albums = result.data as RemoteAlbum[];

      // ... (Keep your validation logic exactly as is) ...
      const albumIds = new Set<string>();
      const albumNumericIds = new Set<string>();
      const songIds = new Set<string>();
      const songNumericIds = new Set<string>();

      for (const album of albums) {
        if (!album.id || !album.numericId || !album.name || !Array.isArray(album.songs)) throw new Error("Invalid album data");
        if (albumIds.has(String(album.id))) throw new Error("Duplicate album id");
        if (albumNumericIds.has(String(album.numericId))) throw new Error("Duplicate album numericId");
        albumIds.add(String(album.id));
        albumNumericIds.add(String(album.numericId));

        for (const song of album.songs) {
          if (!song.id || !song.numericId || !song.title || !song.uri) throw new Error("Invalid song data");
          if (songIds.has(String(song.id))) throw new Error("Duplicate song id");
          if (songNumericIds.has(String(song.numericId))) throw new Error("Duplicate song numericId");
          songIds.add(String(song.id));
          songNumericIds.add(String(song.numericId));
        }
      }

      REMOTE_ALBUMS.splice(0, REMOTE_ALBUMS.length, ...albums);
      ALL_SONGS.splice(0, ALL_SONGS.length, ...REMOTE_ALBUMS.flatMap((a) => a.songs));

      loadedOnce = true;
      notifyCatalogChanged();
      return true;
    } catch (error) {
      console.warn("[Music API] Album refresh failed:", error);
      return false;
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

export function isCatalogLoaded() {
  return loadedOnce;
}

export async function ensureCatalogLoaded(): Promise<void> {
  if (!useSettingsStore.getState().remoteSongsEnabled) return;
  if (loadedOnce) return;
  await refreshRemoteAlbums();
}