import { create } from 'zustand';
import { Song, SortKey } from '../types';
import { storage, KEYS } from '../services/storage/storageService';

interface MediaState {
  songs: Song[];
  sort: SortKey;
  favoritesSong: Record<string, boolean>;
  recentSongIds: string[];

  setSongs: (songs: Song[]) => void;
  setSort: (s: SortKey) => void;
  toggleSongFavorite: (id: string) => void;
  addRecentSong: (id: string) => void;
  hydrateFavorites: () => Promise<void>;

  // ✅ FIX A + B: cleanup helpers used by Home.tsx / Library.tsx
  //    after a song is deleted from the library.
  removeFavourites: (ids: string | string[]) => void;
  pruneFavourites: (ids: string | string[]) => void;
  pruneRecent: (ids: string | string[]) => void;
}

const toIdArray = (input: string | string[]): string[] => {
  if (Array.isArray(input)) return input.map(String);
  return input != null ? [String(input)] : [];
};

export const useMediaStore = create<MediaState>((set, get) => ({
  songs: [],
  sort: 'recent',
  favoritesSong: {},
  recentSongIds: [],

  setSongs: (songs) => set({ songs }),
  setSort: (sort) => set({ sort }),

  toggleSongFavorite: (id) => {
    const cur = get().favoritesSong;
    const next = { ...cur, [id]: !cur[id] };
    // Don't persist false entries — keeps storage tidy.
    if (!next[id]) delete next[id];
    set({ favoritesSong: next });
    storage.set(KEYS.FAVORITES_SONG, next);
  },

  addRecentSong: (id) => {
    const cur = get().recentSongIds.filter((x) => x !== id);
    const next = [id, ...cur].slice(0, 100);
    set({ recentSongIds: next });
    storage.set(KEYS.RECENT_SONGS, next);
  },

  async hydrateFavorites() {
    const [fs, rec] = await Promise.all([
      storage.get<Record<string, boolean>>(KEYS.FAVORITES_SONG, {}),
      storage.get<string[]>(KEYS.RECENT_SONGS, []),
    ]);
    set({ favoritesSong: fs, recentSongIds: rec });
  },

  // ── FIX A: remove favourites for the given IDs ──────────────────────────
  removeFavourites: (input) => {
    const ids = toIdArray(input);
    if (ids.length === 0) return;

    const cur = get().favoritesSong;
    let changed = false;
    const next = { ...cur };
    for (const id of ids) {
      if (next[id]) {
        delete next[id];
        changed = true;
      }
    }
    if (!changed) return;

    set({ favoritesSong: next });
    storage.set(KEYS.FAVORITES_SONG, next);
  },

  // ── FIX B: alias — same semantics, matches the existing call site ───────
  pruneFavourites: (input) => {
    get().removeFavourites(input);
  },

  // ── Bonus: keep recentSongIds clean too ─────────────────────────────────
  pruneRecent: (input) => {
    const ids = toIdArray(input);
    if (ids.length === 0) return;

    const set_ = new Set(ids);
    const cur = get().recentSongIds;
    const next = cur.filter((id) => !set_.has(String(id)));
    if (next.length === cur.length) return;

    set({ recentSongIds: next });
    storage.set(KEYS.RECENT_SONGS, next);
  },
}));