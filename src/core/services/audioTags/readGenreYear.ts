// src/core/services/audioTags/readGenreYear.ts
// Reads genre and year from inside a local MP3 or M4A file.
// Only small pieces are read, so large cover art is never loaded.
import * as FileSystem from "expo-file-system/legacy";

export type GenreYear = { genre: string; year: string };

const GENRES = (
  "Blues|Classic Rock|Country|Dance|Disco|Funk|Grunge|Hip-Hop|Jazz|Metal|New Age|Oldies|" +
  "Other|Pop|R&B|Rap|Reggae|Rock|Techno|Industrial|Alternative|Ska|Death Metal|Pranks|" +
  "Soundtrack|Euro-Techno|Ambient|Trip-Hop|Vocal|Jazz+Funk|Fusion|Trance|Classical|" +
  "Instrumental|Acid|House|Game|Sound Clip|Gospel|Noise|AlternRock|Bass|Soul|Punk|Space|" +
  "Meditative|Instrumental Pop|Instrumental Rock|Ethnic|Gothic|Darkwave|Techno-Industrial|" +
  "Electronic|Pop-Folk|Eurodance|Dream|Southern Rock|Comedy|Cult|Gangsta|Top 40|" +
  "Christian Rap|Pop/Funk|Jungle|Native American|Cabaret|New Wave|Psychedelic|Rave|" +
  "Showtunes|Trailer|Lo-Fi|Tribal|Acid Punk|Acid Jazz|Polka|Retro|Musical|Rock & Roll|Hard Rock"
).split("|");

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

const fromBase64 = (text: string): number[] => {
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < text.length; i++) {
    const v = B64.indexOf(text[i]);
    if (v < 0) continue;
    buffer = ((buffer << 6) | v) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 255);
    }
  }
  return out;
};

const uint = (b: number[], at: number, len: number, base = 256): number => {
  let n = 0;
  for (let i = 0; i < len; i++) n = n * base + (b[at + i] ?? 0);
  return n;
};

const ascii = (b: number[], at: number, len: number): string =>
  String.fromCharCode(...b.slice(at, at + len));

const utf8 = (b: number[]): string => {
  const raw = String.fromCharCode(...b);
  try {
    return decodeURIComponent(
      b.map((x) => "%" + x.toString(16).padStart(2, "0")).join(""),
    );
  } catch {
    return raw;
  }
};

// ID3 text frame: first byte is the encoding
const id3Text = (b: number[]): string => {
  const enc = b[0];
  const body = b.slice(1);
  let out = "";
  if (enc === 1 || enc === 2) {
    const little = body[0] === 0xff && body[1] === 0xfe;
    const bom = little || (body[0] === 0xfe && body[1] === 0xff);
    for (let i = bom ? 2 : 0; i + 1 < body.length; i += 2) {
      const code = little
        ? body[i] | (body[i + 1] << 8)
        : (body[i] << 8) | body[i + 1];
      if (code === 0) break;
      out += String.fromCharCode(code);
    }
  } else {
    const end = body.indexOf(0);
    const cut = end >= 0 ? body.slice(0, end) : body;
    out = enc === 3 ? utf8(cut) : String.fromCharCode(...cut);
  }
  return out.trim();
};

const cleanGenre = (g: string): string => {
  const m = g.match(/^\((\d+)\)(.*)$/) ?? g.match(/^(\d+)()$/);
  if (!m) return g.trim();
  return m[2].trim() || GENRES[Number(m[1])] || "";
};

const cleanYear = (y: string): string => y.match(/(19|20)\d{2}/)?.[0] ?? "";

type Read = (position: number, length: number) => Promise<number[]>;

const readMp3 = async (read: Read, size: number): Promise<GenreYear> => {
  const result = { genre: "", year: "" };
  const head = await read(0, 10);

  if (ascii(head, 0, 3) === "ID3") {
    const version = head[3];
    const end = Math.min(size, 10 + uint(head, 6, 4, 128));
    const headerSize = version === 2 ? 6 : 10;
    let pos = 10;
    if (version > 2 && head[5] & 0x40) {
      const ext = await read(pos, 4);
      pos += version === 4 ? uint(ext, 0, 4, 128) : uint(ext, 0, 4) + 4;
    }
    for (let n = 0; n < 100 && pos + headerSize < end; n++) {
      const h = await read(pos, headerSize);
      if (!h[0]) break; // padding
      const id = ascii(h, 0, version === 2 ? 3 : 4);
      const length =
        version === 2
          ? uint(h, 3, 3)
          : uint(h, 4, 4, version === 4 ? 128 : 256);
      if (length <= 0) break;
      const isGenre = id === "TCON" || id === "TCO";
      const isYear = id === "TYER" || id === "TDRC" || id === "TYE";
      if ((isGenre || isYear) && length < 512) {
        const text = id3Text(await read(pos + headerSize, length));
        if (isGenre) result.genre = cleanGenre(text);
        else result.year = cleanYear(text);
        if (result.genre && result.year) break;
      }
      pos += headerSize + length;
    }
  }

  // old-style ID3v1 tag: the last 128 bytes
  if ((!result.genre || !result.year) && size > 128) {
    const tail = await read(size - 128, 128);
    if (ascii(tail, 0, 3) === "TAG") {
      if (!result.year) result.year = cleanYear(ascii(tail, 93, 4));
      if (!result.genre) result.genre = GENRES[tail[127]] ?? "";
    }
  }
  return result;
};

const readM4a = async (read: Read, size: number): Promise<GenreYear> => {
  const result = { genre: "", year: "" };

  const walk = async (start: number, end: number): Promise<void> => {
    let pos = start;
    for (let n = 0; n < 200 && pos + 8 <= end; n++) {
      const h = await read(pos, 16);
      let length = uint(h, 0, 4);
      let headerSize = 8;
      if (length === 1) {
        length = uint(h, 8, 8);
        headerSize = 16;
      } else if (length === 0) length = end - pos;
      if (length < headerSize) break;
      const type = ascii(h, 4, 4);

      if (type === "moov" || type === "udta" || type === "ilst") {
        await walk(pos + headerSize, pos + length);
      } else if (type === "meta") {
        await walk(pos + headerSize + 4, pos + length);
      } else if (
        (type === "\xa9gen" || type === "\xa9day" || type === "gnre") &&
        length > 24 &&
        length < 512
      ) {
        // value sits inside a "data" box: 16 bytes of header, then the value
        const value = (await read(pos + 8, length - 8)).slice(16);
        if (type === "\xa9day") result.year = cleanYear(utf8(value));
        else if (type === "\xa9gen") result.genre = utf8(value).trim();
        else result.genre = GENRES[uint(value, 0, 2) - 1] ?? "";
      }
      pos += length;
    }
  };

  await walk(0, size);
  return result;
};

export async function readGenreYear(uri: string): Promise<GenreYear> {
  const none = { genre: "", year: "" };
  try {
    const fileUri = uri.startsWith("/") ? `file://${uri}` : uri;
    const info: any = await FileSystem.getInfoAsync(fileUri);
    if (!info.exists || !info.size) return none;

    const read: Read = async (position, length) =>
      fromBase64(
        await FileSystem.readAsStringAsync(fileUri, {
          encoding: "base64" as any,
          position,
          length: Math.max(0, Math.min(length, info.size - position)),
        }),
      );

    const start = await read(0, 12);
    return ascii(start, 4, 4) === "ftyp"
      ? await readM4a(read, info.size)
      : await readMp3(read, info.size);
  } catch {
    return none;
  }
}