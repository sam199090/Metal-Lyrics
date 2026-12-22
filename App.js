import React, { useState, useEffect, useRef } from "react";
import { PipLyrics, getPipDebugStatus } from "./modules/pip-lyrics";
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  StatusBar,
} from "react-native";
 
function parseLrc(lrcText) {
  if (!lrcText) return [];
  const lines = lrcText.split(/\r?\n/);
  const result = [];
  const regex = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\](.*)/;

  for (const line of lines) {
    const match = line.match(regex);
    if (!match) continue;
    const minutes = parseInt(match[1], 10);
    const seconds = parseInt(match[2], 10);
    const frac = (match[3] || "0").padEnd(3, "0").slice(0, 3);
    const time = minutes * 60 + seconds + parseInt(frac, 10) / 1000;
    const text = match[4].trim();
    if (text) {
      result.push({ time, text });
    }
  }
  return result.sort((a, b) => a.time - b.time);
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function App() {
  const [artist, setArtist] = useState("Cradle of Filth");
  const [track, setTrack] = useState("Nymphetamine");
  const [syncedLines, setSyncedLines] = useState([]);
  const [plainLyrics, setPlainLyrics] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fontSize, setFontSize] = useState(18);
  const [showSettings, setShowSettings] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [offsetSec, setOffsetSec] = useState(0);
  const [isPipActive, setIsPipActive] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      setCurrentTime((prev) => +(prev + 0.25).toFixed(2));
    }, 250);
    return () => clearInterval(timer);
  }, [isPlaying]);

  const effectiveTime = Math.max(0, currentTime + offsetSec);

  let activeIndex = -1;
  for (let i = 0; i < syncedLines.length; i++) {
    if (effectiveTime >= syncedLines[i].time) {
      activeIndex = i;
    } else {
      break;
    }
  }

  const currentLine =
    activeIndex >= 0
      ? syncedLines[activeIndex].text
      : syncedLines[0]?.text || plainLyrics.split("\n")[0] || "";
  const nextLine =
    activeIndex >= 0 && activeIndex + 1 < syncedLines.length
      ? syncedLines[activeIndex + 1].text
      : "";
  const trackTitle = `${artist.trim()} - ${track.trim()}`.trim();

  function jumpToFirstLine() {
    if (syncedLines.length > 0) {
      setCurrentTime(syncedLines[0].time);
    }
  }

  useEffect(() => {
    if (activeIndex < 0 || !scrollRef.current) return;
    scrollRef.current.scrollTo({
      y: Math.max(0, activeIndex * 40 - 120),
      animated: true,
    });
  }, [activeIndex]);

  useEffect(() => {
    if (!isPipActive) return;
    try {
      PipLyrics.updateLyrics({
        currentLine,
        nextLine,
        title: trackTitle || "Metal-Lyrics",
        offsetSec,
      });
    } catch {
      // تجاهل إذا لم تُحمّل الوحدة بعد
    }
  }, [isPipActive, currentLine, nextLine, trackTitle, offsetSec]);

  async function handleStartPiP() {
  setError("");
  try {
    const status = getPipDebugStatus();
    if (status !== "ready") {
      setError(`PiP debug status: ${status}`);
      return;
    }
    const started = await PipLyrics.startPiP({
      currentLine,
      nextLine,
      title: trackTitle || "Metal-Lyrics",
      offsetSec,
    });
    setIsPipActive(Boolean(started));
    if (!started) {
      setError("Could not start PiP window.");
    }
  } catch (err) {
    setError(err?.message || "Failed to start PiP.");
  }
}

  function handleStopPiP() {
    try {
      PipLyrics.stopPiP();
    } finally {
      setIsPipActive(false);
    }
  }

  async function fetchLyrics() {
  if (!artist.trim() || !track.trim()) {
    setError("Please enter both artist and track name.");
    return;
  }

  setLoading(true);
  setError("");
  setIsPlaying(false);
  setCurrentTime(0);

  try {
    const query = `${artist.trim()} ${track.trim()}`;
    const url = `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error("Search failed.");
    }

    const results = await response.json();
    if (!Array.isArray(results) || results.length === 0) {
      throw new Error("Lyrics not found on LRCLIB.");
    }

    // نختار أول نتيجة تحتوي على كلمات متزامنة، وإلا نأخذ أول نتيجة متوفرة
    const best =
      results.find((item) => item.syncedLyrics) ||
      results.find((item) => item.plainLyrics) ||
      results[0];

    const parsed = parseLrc(best.syncedLyrics);

    if (parsed.length > 0) {
      setSyncedLines(parsed);
      setPlainLyrics("");
    } else if (best.plainLyrics) {
      setSyncedLines([]);
      setPlainLyrics(best.plainLyrics);
    } else {
      throw new Error("No lyrics available for this track.");
    }
  } catch (err) {
    setSyncedLines([]);
    setPlainLyrics("");
    setError(err.message || "Failed to fetch lyrics.");
  } finally {
    setLoading(false);
  }
}

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <Text style={styles.title}>Metal-Lyrics</Text>
        <View style={styles.row}>
          <TouchableOpacity
            style={[styles.pipButton, isPipActive && styles.pipButtonActive]}
            onPress={isPipActive ? handleStopPiP : handleStartPiP}
          >
            <Text style={styles.buttonText}>
              {isPipActive ? "Stop PiP" : "Start PiP"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.settingsButton}
            onPress={() => setShowSettings((prev) => !prev)}
          >
            <Text style={styles.settingsButtonText}>
              {showSettings ? "Hide" : "Settings"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {showSettings && (
        <View style={styles.settingsPanel}>
          <Text style={styles.label}>Font Size: {fontSize}px</Text>
          <View style={styles.row}>
            <TouchableOpacity
              style={styles.smallButton}
              onPress={() => setFontSize((s) => Math.max(12, s - 2))}
            >
              <Text style={styles.buttonText}>A-</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.smallButton}
              onPress={() => setFontSize((s) => Math.min(30, s + 2))}
            >
              <Text style={styles.buttonText}>A+</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <View style={styles.searchBox}>
        <TextInput
          style={styles.input}
          placeholder="Artist (e.g. Cradle of Filth)"
          placeholderTextColor="#777"
          value={artist}
          onChangeText={setArtist}
        />
        <TextInput
          style={styles.input}
          placeholder="Track title"
          placeholderTextColor="#777"
          value={track}
          onChangeText={setTrack}
        />
        <TouchableOpacity style={styles.searchButton} onPress={fetchLyrics}>
          <Text style={styles.buttonText}>Fetch Synced Lyrics</Text>
        </TouchableOpacity>
      </View>

      {syncedLines.length > 0 && (
        <View style={styles.playerBar}>
          <Text style={styles.timeText}>
            {formatTime(currentTime)} ({offsetSec >= 0 ? `+${offsetSec}s` : `${offsetSec}s`})
          </Text>
          <View style={styles.row}>
            <TouchableOpacity style={styles.smallButton} onPress={jumpToFirstLine}>
              <Text style={styles.buttonText}>Start</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.smallButton}
              onPress={() => setOffsetSec((o) => +(o - 1).toFixed(1))}
            >
              <Text style={styles.buttonText}>-1s</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.playButton}
              onPress={() => setIsPlaying((p) => !p)}
            >
              <Text style={styles.buttonText}>{isPlaying ? "Pause" : "Play"}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.smallButton}
              onPress={() => setOffsetSec((o) => +(o + 1).toFixed(1))}
            >
              <Text style={styles.buttonText}>+1s</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <ScrollView
        ref={scrollRef}
        style={styles.lyricsBox}
        contentContainerStyle={styles.lyricsContent}
      >
        {loading && <ActivityIndicator size="large" color="#e11d48" />}
        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        {!loading && !error && syncedLines.length > 0 && (
          <View>
            {syncedLines.map((line, index) => {
              const isActive = index === activeIndex;
              return (
                <Text
                  key={`${line.time}-${index}`}
                  style={[
                    styles.lineText,
                    { fontSize: isActive ? fontSize + 2 : fontSize - 1 },
                    isActive && styles.activeLineText,
                  ]}
                >
                  {line.text}
                </Text>
              );
            })}
          </View>
        )}

        {!loading && !error && syncedLines.length === 0 && (
          <Text style={[styles.lyricsText, { fontSize }]}>
            {plainLyrics || "Search for a song to load synced lyrics."}
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0b0b0e" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#222",
  },
  title: { color: "#f4f4f5", fontSize: 20, fontWeight: "700" },
  pipButton: {
    backgroundColor: "#27272a",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#3f3f46",
  },
  pipButtonActive: {
    backgroundColor: "#be123c",
    borderColor: "#e11d48",
  },
  settingsButton: {
    backgroundColor: "#1f1f24",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  settingsButtonText: { color: "#e4e4e7", fontSize: 13 },
  settingsPanel: {
    backgroundColor: "#141418",
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#222",
  },
  label: { color: "#d4d4d8", marginBottom: 8 },
  row: { flexDirection: "row", gap: 8, alignItems: "center" },
  smallButton: {
    backgroundColor: "#27272a",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  playButton: {
    backgroundColor: "#be123c",
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 6,
  },
  searchBox: { padding: 14, gap: 8 },
  input: {
    backgroundColor: "#16161a",
    color: "#fafafa",
    borderWidth: 1,
    borderColor: "#2c2c34",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  searchButton: {
    backgroundColor: "#be123c",
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: "center",
  },
  buttonText: { color: "#ffffff", fontWeight: "600" },
  playerBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: "#141418",
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#222",
  },
  timeText: { color: "#f4f4f5", fontSize: 15, fontWeight: "600" },
  lyricsBox: { flex: 1, paddingHorizontal: 16, paddingTop: 12 },
  lyricsContent: { paddingBottom: 40 },
  lineText: { color: "#71717a", marginVertical: 6, lineHeight: 26 },
  activeLineText: { color: "#ffffff", fontWeight: "700" },
  lyricsText: { color: "#e4e4e7", lineHeight: 26 },
  errorText: { color: "#fb7185", fontSize: 14 },
});