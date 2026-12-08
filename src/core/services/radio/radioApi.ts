// src/core/services/radio/radioApi.ts
export type RadioStation = {
  stationuuid: string;
  name: string;
  url: string;
  url_resolved: string;
  favicon: string;
  tags: string;
  language: string;
  country?: string;
  codec?: string;
  bitrate?: number;
  [key: string]: any;
};

const SERVERS = [
  "https://de1.api.radio-browser.info",
  "https://nl1.api.radio-browser.info",
  "https://at1.api.radio-browser.info",
];

/** The one station we care about — "Bollywood 2010's" */
const BOLLYWOOD_2010_UUID = "0db90d9a-4ecc-450c-b8fa-695405b24587";

async function fetchJson(path: string): Promise<any> {
  let lastErr: any;
  for (const base of SERVERS) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch(`${base}${path}`, {
        headers: { Accept: "application/json" },
        signal: ctrl.signal,
      });
      clearTimeout(t);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (Array.isArray(data)) return data;
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error(lastErr?.message || "Unable to reach radio servers.");
}

function clean(list: any[]): RadioStation[] {
  const seen = new Set<string>();
  const out: RadioStation[] = [];
  for (const s of list) {
    const url = s?.url_resolved || s?.url;
    if (!s?.stationuuid || !s?.name || !url) continue;
    // Drop non-https — Android blocks cleartext HTTP by default
    if (!/^https:\/\//i.test(url)) continue;
    const key = String(s.name).trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...s, name: String(s.name).trim() });
  }
  out.sort((a, b) => {
    const ah = (a.url_resolved || a.url).startsWith("https") ? 0 : 1;
    const bh = (b.url_resolved || b.url).startsWith("https") ? 0 : 1;
    return ah - bh;
  });
  return out;
}

const BASE = "order=clickcount&reverse=true&hidebroken=true&limit=80";

/**
 * Get the exact "Bollywood 2010's" station by UUID.
 * Most reliable — bypasses name-search quirks.
 */
export async function getBollywood2010Station(): Promise<RadioStation> {
  const raw = await fetchJson(`/json/stations/byuuid/${BOLLYWOOD_2010_UUID}`);
  const list = clean(raw);
  const station = list[0];
  if (!station) {
    throw new Error("Bollywood 2010's station not found");
  }
  return station;
}

/**
 * Fallback name-search (kept for compatibility).
 * Returns only stations matching /bollywood 2010/i.
 */
export async function getBollywoodRadio(): Promise<RadioStation[]> {
  try {
    const exact = await getBollywood2010Station();
    return [exact];
  } catch (e) {
    console.warn("[radioApi] UUID lookup failed, falling back to search:", e);
  }

  const list = clean(
    await fetchJson(
      `/json/stations/search?name=${encodeURIComponent(
        "bollywood 2010",
      )}&${BASE}`,
    ),
  );
  return list.filter((s) => /bollywood\s*2010/i.test(s.name));
}

export async function getHindiRadio(): Promise<RadioStation[]> {
  return clean(await fetchJson(`/json/stations/search?language=hindi&${BASE}`));
}

export async function searchRadio(query: string): Promise<RadioStation[]> {
  const q = encodeURIComponent(query.trim());
  return clean(await fetchJson(`/json/stations/search?name=${q}&${BASE}`));
}