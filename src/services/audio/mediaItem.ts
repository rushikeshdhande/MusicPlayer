// src/services/audio/mediaItem.ts
import { Song } from '../../types';

export const toArtworkUri = (p?: string | null): string | undefined => {
  if (!p) return undefined;
  return /^(https?:|file:|content:|data:)/.test(p) ? p : `file://${p}`;
};

export function songToMediaItem(song: Song) {
  const art = (song as any).artwork ?? song.albumArt;

  // RNTP v5 requires duration to be a valid number (not undefined)
  const safeDuration = (song.duration && song.duration > 0) ? song.duration : 0;

  return {
    mediaId: String(song.id),
    url: song.uri,
    title: song.title || 'Untitled',
    artist: song.artist || 'Various Artists',
    albumTitle: song.album || 'Untitled Album',
    artworkUrl: toArtworkUri(art),
    duration: safeDuration, // 👈 Now always a number
  };
}