// src/navigation/types.ts

// ── Shared param shapes ──────────────────────────────────────────────────
export type AlbumDetailsParams = {
  albumName: string;
  songIds?: string[];
  artwork?: string;
  selectedSongId?: string;
  selectedSongNumericId?: string;
};

// ─────────────────────────────────────────────────────────────────────────
// Root stack — everything registered in the root <Stack.Navigator>
// (navigation.tsx).
// ─────────────────────────────────────────────────────────────────────────
export type RootStackParamList = {
  Tabs: undefined;
  MusicPlayer: undefined;   // ✅ ADDED — Fullscreen player route
  Queue: undefined;
  Settings: undefined;
  Account: undefined;

  Artists: undefined;
  ArtistDetails: { artistName: string };

  MusicVideos: undefined;

  AlbumDetails: AlbumDetailsParams;

  Playlists: undefined;
  PlaylistDetails: { playlistId: string };
  FavouriteSongs: undefined;

  // ✅ YourEssentials — new curated essentials screen
  YourEssentials: undefined;
};

// ✅ TabParamList — all 5 tabs
export type TabParamList = {
  Home: undefined;
  New: undefined;
  Radio: undefined;
  Library: undefined;
  Search: undefined;
};

// ── Sub-stack param lists ────────────────────────────────────────────────

export type HomeStackParamList = {
  HomeMain: undefined;
  Songs: undefined;
  Albums: undefined;
  AlbumDetails: AlbumDetailsParams;
  MusicVideos: undefined;
  Artists: undefined;
  ArtistDetails: { artistName: string };
  YourEssentials: undefined;
};

export type NewStackParamList = {
  NewMain: undefined;
};

export type RadioStackParamList = {
  RadioMain: undefined;
};

export type SearchStackParamList = {
  SearchMain: undefined;
};

export type LibraryStackParamList = {
  LibraryMain: undefined;
  Songs: undefined;
  Albums: undefined;
  AlbumDetails: AlbumDetailsParams;
  Playlists: undefined;
  PlaylistDetails: { playlistId: string };
  FavouriteSongs: undefined;
  MusicVideos: undefined;
  Artists: undefined;
  ArtistDetails: { artistName: string };
  YourEssentials: undefined;
};