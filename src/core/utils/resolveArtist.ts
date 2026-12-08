export interface ResolveArtistNameInput {
  taggedAlbumArtist?: string | null;
  storeAlbumArtist?: string | null;
  catalogAlbumArtist?: string | null;
  taggedArtist?: string | null;
  storeArtist?: string | null;
}

export function resolveArtistName(input: ResolveArtistNameInput): string {
  return (
    input.taggedAlbumArtist ||
    input.storeAlbumArtist ||
    input.catalogAlbumArtist ||
    input.taggedArtist ||
    input.storeArtist ||
    "Unknown Artist"
  );
}