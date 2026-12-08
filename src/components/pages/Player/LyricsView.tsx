// src/components/player/LyricsView.tsx
import React, { useEffect, useState, useRef, useMemo, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  LayoutChangeEvent,
  NativeSyntheticEvent,
  NativeScrollEvent,
  Platform,
  TouchableOpacity,
  TextStyle, // ✅ ADDED: Import TextStyle
} from "react-native";
import { getCachedTags, readAndCacheTags } from "../../../core/services/audioTags/tagService";

interface LyricsViewProps {
  songId: string;
  song?: any;
  uri?: string;
  title?: string;
  artist?: string;
  isVideo?: boolean;
  position?: number; 
  duration?: number; 
  onSeek?: (time: number) => void;
  isPlaying?: boolean; 
}

type LyricLine = {
  time: number;
  text: string;
};

export function useLyricsAvailability(songId: string, song: any, title?: string, artist?: string) {
  const [available, setAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    let isMounted = true;
    setAvailable(null);

    const check = async () => {
      if (song?.lyrics) { if (isMounted) setAvailable(true); return; }
      const cached = getCachedTags(songId);
      if (cached?.lyrics) { if (isMounted) setAvailable(true); return; }
      
      if (title && artist) {
        try {
          const cleanTitle = title.replace(/\(.*?\)/g, "").replace(/\.[a-z0-9]+$/i, "").trim();
          const cleanArtist = artist.split(",")[0].trim();
          const url = `https://lrclib.net/api/search?track_name=${encodeURIComponent(cleanTitle)}&artist_name=${encodeURIComponent(cleanArtist)}`;
          
          const res = await fetch(url);
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data) && data.length > 0) {
              const bestMatch = data.find((d: any) => d.syncedLyrics || d.plainLyrics);
              if (bestMatch) {
                if (isMounted) { setAvailable(true); return; }
              }
            }
          }
        } catch (e) {}
      }
      
      if (isMounted) setAvailable(false);
    };

    check();
    return () => { isMounted = false; };
  }, [songId, song, title, artist]);

  return available;
}

const getSystemFont = () => {
  return Platform.select({
    ios: "System", 
    android: "sans-serif", 
    default: "sans-serif",
  });
};

function parseLyrics(raw: string, totalDuration: number): { lines: LyricLine[]; synced: boolean } {
  if (!raw || typeof raw !== "string") return { lines: [], synced: false };
  
  const lrcRegex = /\[(\d{2}):(\d{2})(?:\.(\d{2,3}))?\](.*)/;
  const parsed: LyricLine[] = [];
  let isSynced = false;

  raw.split("\n").forEach((line) => {
    const match = line.trim().match(lrcRegex);
    if (match) {
      isSynced = true;
      const min = parseInt(match[1], 10);
      const sec = parseInt(match[2], 10);
      const ms = match[3] ? parseInt(match[3].padEnd(3, "0"), 10) : 0;
      const time = min * 60 + sec + ms / 1000;
      const text = match[4].trim();
      if (text) parsed.push({ time, text });
    } else if (!isSynced && line.trim()) {
      parsed.push({ time: -1, text: line.trim() });
    }
  });

  if (!isSynced && parsed.length > 0 && totalDuration > 0) {
    const startOffset = 5;
    const endOffset = totalDuration - 10;
    const playableDuration = Math.max(10, endOffset - startOffset);
    const timePerLine = playableDuration / parsed.length;
    
    parsed.forEach((line, index) => {
      line.time = startOffset + (index * timePerLine);
    });
    return { lines: parsed, synced: true }; 
  }

  return { lines: parsed, synced: isSynced };
}

export default function LyricsView({
  songId,
  song,
  uri,
  title,
  artist,
  isVideo,
  position = 0,
  duration = 0,
  onSeek,
  isPlaying = false, 
}: LyricsViewProps) {
  const [rawLyrics, setRawLyrics] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const scrollViewRef = useRef<ScrollView>(null);
  const [lineYPositions, setLineYPositions] = useState<number[]>([]);
  const [containerHeight, setContainerHeight] = useState(0);

  const [manualScroll, setManualScroll] = useState(false);
  const manualScrollTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isVideo || !songId) return;

    let isMounted = true;
    setLoading(true);
    setRawLyrics(null);
    setLineYPositions([]);
    setManualScroll(false);

    const fetchLyrics = async () => {
      if (song?.lyrics) {
        if (isMounted) { setRawLyrics(song.lyrics); setLoading(false); }
        return;
      }

      const cached = getCachedTags(songId);
      if (cached?.lyrics) {
        if (isMounted) { setRawLyrics(cached.lyrics); setLoading(false); }
        return;
      }

      if (uri && !uri.startsWith("http")) {
        try {
          const tags = await readAndCacheTags(songId, uri);
          if (tags.lyrics) {
            if (isMounted) { setRawLyrics(tags.lyrics); setLoading(false); }
            return;
          }
        } catch (e) {}
      }

      if (title && artist) {
        const cleanTitle = title.replace(/\(.*?\)/g, "").replace(/\.[a-z0-9]+$/i, "").trim();
        const cleanArtist = artist.split(",")[0].trim(); 
        
        try {
          const url = `https://lrclib.net/api/search?track_name=${encodeURIComponent(cleanTitle)}&artist_name=${encodeURIComponent(cleanArtist)}`;
          const res = await fetch(url);
          
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data) && data.length > 0) {
              const bestMatch = data.find((d: any) => d.syncedLyrics || d.plainLyrics);
              if (bestMatch) {
                const lyricsText = bestMatch.syncedLyrics || bestMatch.plainLyrics;
                if (lyricsText && isMounted) {
                  setRawLyrics(lyricsText);
                  setLoading(false);
                  return;
                }
              }
            }
          }
        } catch (error) {}
      }

      if (isMounted) { setRawLyrics(null); setLoading(false); }
    };

    fetchLyrics();

    return () => {
      isMounted = false;
      if (manualScrollTimeout.current) clearTimeout(manualScrollTimeout.current);
    };
  }, [songId, song, uri, title, artist, isVideo]);

  const parsedData = useMemo(() => {
    return parseLyrics(rawLyrics || "", duration);
  }, [rawLyrics, duration]);

  let activeIndex = -1;
  if (parsedData.synced && parsedData.lines.length > 0) {
    for (let i = 0; i < parsedData.lines.length; i++) {
      if (parsedData.lines[i].time <= position && parsedData.lines[i].time >= 0) {
        activeIndex = i;
      } else if (parsedData.lines[i].time > position) {
        break;
      }
    }
  }

  useEffect(() => {
    if (manualScroll || activeIndex < 0) return;
    const y = lineYPositions[activeIndex];
    if (y !== undefined && scrollViewRef.current) {
      const targetY = y - containerHeight / 2 + 20; 
      scrollViewRef.current.scrollTo({
        y: Math.max(0, targetY),
        animated: true,
      });
    }
  }, [activeIndex, lineYPositions, containerHeight, manualScroll]);

  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setManualScroll(true);
    if (manualScrollTimeout.current) clearTimeout(manualScrollTimeout.current);
    manualScrollTimeout.current = setTimeout(() => {
      setManualScroll(false);
    }, 4000);
  }, []);

  if (isVideo) return null;

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="small" color="rgba(255,255,255,0.7)" />
        <Text style={styles.loadingText}>Searching for lyrics...</Text>
      </View>
    );
  }

  if (!rawLyrics || parsedData.lines.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>Lyrics not available for this song.</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.dotsContainer}>
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={[
              styles.dot,
              { backgroundColor: isPlaying ? "#ffffff" : "rgba(255,255,255,0.1)" }
            ]}
          />
        ))}
      </View>

      <ScrollView
        ref={scrollViewRef}
        style={styles.container}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        onLayout={(e: LayoutChangeEvent) => setContainerHeight(e.nativeEvent.layout.height)}
      >
        {parsedData.lines.map((line, index) => {
          const isActive = index === activeIndex;
          const isPast = index < activeIndex;

          // ✅ Explicit type casting to avoid TS errors
          let textStyle: TextStyle = styles.inactiveLyric;
          if (parsedData.synced) {
            if (isActive && isPlaying) textStyle = styles.activeLyric;
            else if (isActive && !isPlaying) textStyle = styles.pausedLyric;
            else if (isPast) textStyle = styles.pastLyric;
          }

          return (
            <View
              key={index}
              onLayout={(e) => {
                const { y } = e.nativeEvent.layout;
                setLineYPositions((prev) => {
                  const next = [...prev];
                  next[index] = y;
                  return next;
                });
              }}
              style={styles.lineWrapper}
            >
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => onSeek && line.time >= 0 && onSeek(line.time)}
              >
                <Text
                  style={[
                    styles.lyricsText,
                    { fontFamily: getSystemFont() }, 
                    textStyle
                  ]}
                >
                  {line.text}
                </Text>
              </TouchableOpacity>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  dotsContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 10,
    marginBottom: 10,
    gap: 8,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  container: {
    flex: 1,
    width: "100%",
    paddingHorizontal: 24,
  },
  scrollContent: {
    paddingTop: 20,
    paddingBottom: 200,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
    marginTop: 40,
  },
  loadingText: {
    color: "rgba(255,255,255,0.6)",
    marginTop: 12,
    fontSize: 14,
  },
  emptyText: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 16,
    textAlign: "center",
    fontStyle: "italic",
  },
  lineWrapper: {
    paddingVertical: 10,
  },
  lyricsText: {
    fontSize: 24,
    lineHeight: 40, 
    textAlign: "center",
    fontWeight: "600",
    textShadowColor: "rgba(0,0,0,0.3)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  
  inactiveLyric: {
    color: "rgba(255, 255, 255, 0.4)", 
    fontWeight: "600",
  },
  activeLyric: {
    color: "#ffffff",                  
    fontWeight: "800",
    fontSize: 28,
  },
  pausedLyric: {
    color: "rgba(255, 255, 255, 0.8)", 
    fontWeight: "800",
    fontSize: 28,
  },
  pastLyric: {
    color: "rgba(255, 255, 255, 0.2)", 
    fontWeight: "600",
  },
});