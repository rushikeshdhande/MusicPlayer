// src/hooks/useArtworkCache.ts
import { useCallback, useEffect, useRef, useState } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as MediaLibrary from 'expo-media-library/legacy';

const CACHE_KEY = '@artwork_map_v4';
const ART_DIR = `${FileSystem.documentDirectory}artwork_cache/`;
const MAX_TAG_BYTES = 8 * 1024 * 1024;
const BATCH_SIZE = 4;
const MAX_RETRIES = 2;

type ArtworkMap = Record<string, string>;

// ─── base64 helpers ─────────────────────────────────────────────────
const B64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_LOOKUP = (() => {
  const t = new Uint8Array(256);
  for (let i = 0; i < B64_CHARS.length; i++) t[B64_CHARS.charCodeAt(i)] = i;
  return t;
})();

const base64ToBytes = (b64: string): Uint8Array => {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const outLen = Math.floor((clean.length * 3) / 4);
  const out = new Uint8Array(outLen);
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = B64_LOOKUP[clean.charCodeAt(i)] || 0;
    const b = B64_LOOKUP[clean.charCodeAt(i + 1)] || 0;
    const c = B64_LOOKUP[clean.charCodeAt(i + 2)] || 0;
    const d = B64_LOOKUP[clean.charCodeAt(i + 3)] || 0;
    if (p < outLen) out[p++] = (a << 2) | (b >> 4);
    if (p < outLen) out[p++] = ((b & 15) << 4) | (c >> 2);
    if (p < outLen) out[p++] = ((c & 3) << 6) | d;
  }
  return out;
};

const bytesToBase64 = (bytes: Uint8Array): string => {
  let out = '';
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < len ? bytes[i + 1] : 0;
    const b2 = i + 2 < len ? bytes[i + 2] : 0;
    out += B64_CHARS[b0 >> 2];
    out += B64_CHARS[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < len ? B64_CHARS[((b1 & 15) << 2) | (b2 >> 6)] : '=';
    out += i + 2 < len ? B64_CHARS[b2 & 63] : '=';
  }
  return out;
};

const readBytes = async (uri: string, position: number, length: number) => {
  const b64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
    position,
    length,
  });
  return base64ToBytes(b64);
};

// ─── ID3 APIC reader ────────────────────────────────────────────────
const syncSafe = (b: Uint8Array, o: number) =>
  ((b[o] & 0x7f) << 21) |
  ((b[o + 1] & 0x7f) << 14) |
  ((b[o + 2] & 0x7f) << 7) |
  (b[o + 3] & 0x7f);

const be32 = (b: Uint8Array, o: number) =>
  ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

const removeUnsync = (b: Uint8Array): Uint8Array => {
  const out = new Uint8Array(b.length);
  let p = 0;
  for (let i = 0; i < b.length; i++) {
    out[p++] = b[i];
    if (b[i] === 0xff && i + 1 < b.length && b[i + 1] === 0x00) i++;
  }
  return out.subarray(0, p);
};

const imageExt = (img: Uint8Array, mime: string): string => {
  if (img[0] === 0xff && img[1] === 0xd8) return 'jpg';
  if (img[0] === 0x89 && img[1] === 0x50 && img[2] === 0x4e) return 'png';
  if (img[0] === 0x47 && img[1] === 0x49 && img[2] === 0x46) return 'gif';
  if (img[0] === 0x52 && img[1] === 0x49 && img[2] === 0x46) return 'webp';
  const m = mime.toLowerCase();
  if (m.includes('png')) return 'png';
  if (m.includes('gif')) return 'gif';
  if (m.includes('webp')) return 'webp';
  return 'jpg';
};

type Picture = { bytes: Uint8Array; ext: string };

const parseApic = (data: Uint8Array, isV22: boolean): Picture | null => {
  if (data.length < 8) return null;
  const enc = data[0];
  let i = 1;
  let mime = '';

  if (isV22) {
    mime = String.fromCharCode(data[1], data[2], data[3]);
    i = 4;
  } else {
    while (i < data.length && data[i] !== 0) {
      mime += String.fromCharCode(data[i]);
      i++;
    }
    i++;
  }

  i++;

  if (enc === 1 || enc === 2) {
    while (i + 1 < data.length && !(data[i] === 0 && data[i + 1] === 0)) i += 2;
    i += 2;
  } else {
    while (i < data.length && data[i] !== 0) i++;
    i++;
  }

  if (i >= data.length) return null;
  const img = data.subarray(i);
  if (img.length < 32) return null;
  return { bytes: img, ext: imageExt(img, mime) };
};

async function readId3Picture(uri: string): Promise<Picture | null> {
  const header = await readBytes(uri, 0, 10);
  if (
    header.length < 10 ||
    header[0] !== 0x49 ||
    header[1] !== 0x44 ||
    header[2] !== 0x33
  ) {
    return null;
  }

  const major = header[3];
  const flags = header[5];
  const tagSize = syncSafe(header, 6);
  if (tagSize <= 0) return null;

  let body = await readBytes(uri, 10, Math.min(tagSize, MAX_TAG_BYTES));
  if (flags & 0x80 && major < 4) body = removeUnsync(body);

  let pos = 0;
  if (major >= 3 && flags & 0x40) {
    pos += major === 4 ? syncSafe(body, 0) : be32(body, 0) + 4;
  }

  const isV22 = major === 2;
  const idLen = isV22 ? 3 : 4;
  const hdrLen = isV22 ? 6 : 10;

  while (pos + hdrLen <= body.length) {
    let id = '';
    for (let k = 0; k < idLen; k++) id += String.fromCharCode(body[pos + k]);
    if (!/^[A-Z0-9]+$/.test(id)) break;

    let size: number;
    if (isV22)
      size = (body[pos + 3] << 16) | (body[pos + 4] << 8) | body[pos + 5];
    else if (major === 4) size = syncSafe(body, pos + 4);
    else size = be32(body, pos + 4);

    const start = pos + hdrLen;
    if (size <= 0 || start + size > body.length) break;

    if (id === 'APIC' || id === 'PIC') {
      let data = body.subarray(start, start + size);
      if (major === 4) {
        const fFlags = body[pos + 9];
        if (fFlags & 0x01) data = data.subarray(4);
        if (fFlags & 0x02) data = removeUnsync(data);
      }
      const pic = parseApic(data, isV22);
      if (pic) return pic;
    }

    pos = start + size;
  }
  return null;
}

// ─── Cache helpers ──────────────────────────────────────────────────
async function ensureDir() {
  const info = await FileSystem.getInfoAsync(ART_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(ART_DIR, { intermediates: true });
  }
}

async function loadPersistedMap(): Promise<ArtworkMap> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as ArtworkMap;

    const verified: ArtworkMap = {};
    for (const [id, uri] of Object.entries(parsed)) {
      if (!uri.startsWith('file://')) {
        verified[id] = uri;
        continue;
      }
      const info = await FileSystem.getInfoAsync(uri);
      if (info.exists) verified[id] = uri;
    }
    return verified;
  } catch {
    return {};
  }
}

function persistMap(map: ArtworkMap) {
  AsyncStorage.setItem(CACHE_KEY, JSON.stringify(map)).catch(() => {});
}

async function writeArtworkFile(
  songId: string,
  pic: Picture,
): Promise<string | null> {
  try {
    const path = `${ART_DIR}${songId}.${pic.ext}`;
    await FileSystem.writeAsStringAsync(path, bytesToBase64(pic.bytes), {
      encoding: FileSystem.EncodingType.Base64,
    });
    return path;
  } catch {
    return null;
  }
}

type ExtractResult =
  | { kind: 'ok'; uri: string }
  | { kind: 'empty' }
  | { kind: 'error' };

const asValidUri = (v?: string | null): string | undefined => {
  if (!v || typeof v !== 'string') return undefined;
  const t = v.trim();
  if (!t) return undefined;
  if (
    t.startsWith('http://') ||
    t.startsWith('https://') ||
    t.startsWith('file://') ||
    t.startsWith('content://') ||
    t.startsWith('data:')
  ) {
    return t;
  }
  return `file://${t}`;
};

const isLocalFilePath = (uri?: string | null): uri is string =>
  !!uri && typeof uri === 'string' && uri.startsWith('file://');

const isRemoteUri = (uri?: string | null): boolean =>
  !!uri &&
  (uri.startsWith('http://') || uri.startsWith('https://'));

async function extractArtworkForSong(song: any): Promise<ExtractResult> {
  try {
    const provided =
      asValidUri(song?.artwork) ??
      asValidUri(song?.artworkUri) ??
      asValidUri(song?.albumArt) ??
      asValidUri(song?.cover);
    if (provided) return { kind: 'ok', uri: provided };

    if (isRemoteUri(song?.uri)) {
      return { kind: 'empty' };
    }

    let assetInfo: any = null;
    try {
      assetInfo = await MediaLibrary.getAssetInfoAsync(song.id);
    } catch {
      assetInfo = null;
    }

    const albumArt = asValidUri(
      assetInfo?.album?.albumArt ??
        assetInfo?.albumArt ??
        (assetInfo as any)?.album?.albumArt,
    );
    if (albumArt) return { kind: 'ok', uri: albumArt };

    const fileUri =
      (isLocalFilePath(assetInfo?.localUri) && assetInfo!.localUri) ||
      (isLocalFilePath(song?.uri) && song.uri) ||
      undefined;

    if (fileUri) {
      try {
        const pic = await readId3Picture(fileUri);
        if (pic) {
          const written = await writeArtworkFile(String(song.id), pic);
          if (written) return { kind: 'ok', uri: written };
          return { kind: 'error' };
        }
        return { kind: 'empty' };
      } catch {
        return { kind: 'error' };
      }
    }

    if (assetInfo?.uri && assetInfo.uri.startsWith('content://')) {
      return { kind: 'ok', uri: assetInfo.uri };
    }

    return { kind: 'empty' };
  } catch {
    return { kind: 'error' };
  }
}

// ─── Hook ───────────────────────────────────────────────────────────
export function useArtworkCache(songs: { id: string }[] | undefined | null) {
  const [map, setMap] = useState<ArtworkMap>({});
  const [ready, setReady] = useState(false);

  // ── Stable id signature ─────────────────────────────────────────
  // We only want the extraction effect to run when the SET of song ids
  // changes — not when the caller passes a new array identity with the
  // same contents (which happens on every store update).
  const songIdsKey = (() => {
    if (!songs || songs.length === 0) return '';
    const ids: string[] = [];
    for (let i = 0; i < songs.length; i++) ids.push(String(songs[i].id));
    ids.sort();
    return ids.join('|');
  })();

  const runningRef = useRef(false);
  const cancelledRef = useRef(false);
  const resolvedRef = useRef<Set<string>>(new Set());
  const retriesRef = useRef<Map<string, number>>(new Map());
  const mapRef = useRef<ArtworkMap>({});
  const lastIdsKeyRef = useRef<string>('');

  useEffect(() => {
    mapRef.current = map;
  }, [map]);

  // ─── load persisted map once ───
  useEffect(() => {
    let alive = true;
    (async () => {
      await ensureDir();
      const persisted = await loadPersistedMap();
      if (!alive) return;
      // Only set if actually different — avoids a needless render.
      if (Object.keys(persisted).length > 0) {
        setMap(persisted);
        mapRef.current = persisted;
      }
      for (const id of Object.keys(persisted)) resolvedRef.current.add(id);
      setReady(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  // ─── background extraction ───
  useEffect(() => {
    if (!ready) return;
    if (!songs || songs.length === 0) return;

    // Bail if the id set hasn't changed since the last run.
    if (lastIdsKeyRef.current === songIdsKey) return;
    lastIdsKeyRef.current = songIdsKey;

    if (runningRef.current) return;

    const missing = songs.filter((s) => {
      const id = String(s.id);
      if (mapRef.current[id]) return false;
      if (resolvedRef.current.has(id)) return false;
      const tries = retriesRef.current.get(id) ?? 0;
      if (tries >= MAX_RETRIES) return false;
      return true;
    });

    if (missing.length === 0) return;

    runningRef.current = true;
    cancelledRef.current = false;
    let cancelled = false;

    (async () => {
      for (let i = 0; i < missing.length; i += BATCH_SIZE) {
        if (cancelled || cancelledRef.current) break;

        const batch = missing.slice(i, i + BATCH_SIZE);
        const results = await Promise.all(
          batch.map((s) => extractArtworkForSong(s)),
        );

        const found: ArtworkMap = {};
        batch.forEach((s, idx) => {
          const res = results[idx];
          const id = String(s.id);

          if (res.kind === 'ok') {
            found[id] = res.uri;
            resolvedRef.current.add(id);
          } else if (res.kind === 'empty') {
            resolvedRef.current.add(id);
          } else {
            const tries = (retriesRef.current.get(id) ?? 0) + 1;
            retriesRef.current.set(id, tries);
          }
        });

        if (
          Object.keys(found).length > 0 &&
          !cancelled &&
          !cancelledRef.current
        ) {
          setMap((prev) => {
            // 🔑 Skip state update if nothing actually changed.
            let changed = false;
            for (const k of Object.keys(found)) {
              if (prev[k] !== found[k]) {
                changed = true;
                break;
              }
            }
            if (!changed) return prev;
            const next = { ...prev, ...found };
            mapRef.current = next;
            persistMap(next);
            return next;
          });
        }
      }

      runningRef.current = false;
    })();

    return () => {
      cancelled = true;
      cancelledRef.current = true;
      runningRef.current = false;
    };
  }, [ready, songIdsKey, songs]);

  const remove = useCallback((songId: string) => {
    const id = String(songId);
    resolvedRef.current.delete(id);
    retriesRef.current.delete(id);
    setMap((prev) => {
      const next = { ...prev };
      const uri = next[songId];
      delete next[songId];
      mapRef.current = next;
      if (uri && uri.startsWith('file://')) {
        FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
      }
      persistMap(next);
      return next;
    });
  }, []);

  const clear = useCallback(async () => {
    resolvedRef.current.clear();
    retriesRef.current.clear();
    setMap({});
    mapRef.current = {};
    await AsyncStorage.removeItem(CACHE_KEY);
    try {
      await FileSystem.deleteAsync(ART_DIR, { idempotent: true });
      await ensureDir();
    } catch {}
  }, []);

  return { artworkMap: map, ready, remove, clear };
}