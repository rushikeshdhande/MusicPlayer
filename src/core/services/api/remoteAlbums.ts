
export type RemoteSong = {
  id: string;
  numericId: string;
  title: string;
  artist: string;
  album: string;
  uri: string;
  duration?: number;
  artwork?: string;
  albumArt?: string;
  isFavorite?: boolean;
  dateAdded?: number;
  dateModified?: number;
};

export type RemoteAlbum = {
  genre?: string;
  digitalMaster?: boolean;
  year?: number | string;
  id: string;
  numericId: string;
  name: string;
  artist: string;
  artwork: string;
  songs: RemoteSong[];
};

// Catalog à¤†à¤¤à¤¾ API à¤®à¤§à¥‚à¤¨ load à¤¹à¥‹à¤ˆà¤².
export const REMOTE_ALBUMS: RemoteAlbum[] = [];

export const ALL_SONGS: RemoteSong[] = [];

/** Match by stable numericId first, then by raw id. */
export function findSongByNumericId(
  numericId: string | null | undefined
) {
  if (numericId == null) return undefined;

  const id = String(numericId);

  return ALL_SONGS.find(
    (song) =>
      String(song.numericId) === id ||
      String(song.id) === id
  );
}

export function findSongById(
  id: string | null | undefined
) {
  if (id == null) return undefined;

  return ALL_SONGS.find(
    (song) => String(song.id) === String(id)
  );
}

export function findAlbumByNumericId(
  numericId: string | null | undefined
) {
  if (numericId == null) return undefined;

  const id = String(numericId);

  return REMOTE_ALBUMS.find(
    (album) =>
      String(album.numericId) === id ||
      String(album.id) === id
  );
}

export function findAlbumById(
  id: string | null | undefined
) {
  if (id == null) return undefined;

  return REMOTE_ALBUMS.find(
    (album) => String(album.id) === String(id)
  );
}

/** Resolve the album that owns a given song. */
export function findAlbumForSong(
  song:
    | RemoteSong
    | { id?: string; album?: string }
    | null
    | undefined
) {
  if (!song) return undefined;

  return (
    REMOTE_ALBUMS.find((album) =>
      album.songs.some((item) => item.id === song.id)
    ) ||
    REMOTE_ALBUMS.find(
      (album) => album.name === song.album
    )
  );
}

