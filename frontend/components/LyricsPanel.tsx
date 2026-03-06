"use client";

import React, { memo, useState, useEffect, useRef } from "react";
import { api } from "@/lib/api";

interface LyricsPanelProps {
  title: string;
  artist: string;
  currentTime: number;
  duration: number;
  playing: boolean;
  onClose: () => void;
  /** If true, render as full-width inline (for Now Playing view) instead of floating panel */
  inline?: boolean;
}

const LyricsPanel = memo(({ title, artist, currentTime, duration, playing, onClose, inline }: LyricsPanelProps) => {
  const [lyrics, setLyrics] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [source, setSource] = useState("");
  const [error, setError] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastTitleRef = useRef("");

  // Fetch lyrics when title/artist changes
  useEffect(() => {
    const key = `${title}::${artist}`;
    if (key === lastTitleRef.current) return;
    lastTitleRef.current = key;

    if (!title || !artist) { setLyrics(null); setLoading(false); return; }

    setLoading(true);
    setError(false);
    setLyrics(null);

    (async () => {
      try {
        // Try lyrics.ovh / musixmatch first
        const res: any = await api.searchLyrics(artist, title);
        if (res?.found && res?.lyrics) {
          setLyrics(res.lyrics);
          setSource(res.source || "lyrics");
          setLoading(false);
          return;
        }

        // Fallback: Genius search → get lyrics
        const genius: any = await api.geniusSearch(`${title} ${artist}`);
        if (genius?.hits?.[0]?.id) {
          const gLyrics: any = await api.geniusLyrics(genius.hits[0].id);
          if (gLyrics?.lyrics) {
            setLyrics(gLyrics.lyrics);
            setSource("genius");
            setLoading(false);
            return;
          }
        }

        setError(true);
      } catch {
        setError(true);
      }
      setLoading(false);
    })();
  }, [title, artist]);

  // Auto-scroll based on playback position (rough estimate)
  useEffect(() => {
    if (!lyrics || !playing || !containerRef.current || !duration) return;
    const progress = Math.max(0, Math.min(1, currentTime / duration));
    const el = containerRef.current;
    const scrollTarget = (el.scrollHeight - el.clientHeight) * progress;
    el.scrollTo({ top: scrollTarget, behavior: "smooth" });
  }, [Math.floor(currentTime / 3)]); // update every ~3 seconds

  const lines = lyrics?.split("\n") || [];

  if (inline) {
    return (
      <div className="flex flex-col h-full">
        <div className="text-base font-bold mb-3 flex items-center gap-2" style={{ color: "rgba(255,255,255,0.5)" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="2" strokeLinecap="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
          LYRICS
          {source && <span className="text-[10px] font-normal px-2 py-0.5 rounded-full" style={{ background: "rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.3)" }}>{source}</span>}
        </div>
        <div ref={containerRef} className="flex-1 overflow-y-auto pretty-scroll" style={{ maxHeight: "60vh" }}>
          {loading ? (
            <div className="py-8 text-center" style={{ color: "rgba(255,255,255,0.3)" }}>
              <div className="text-2xl mb-2">♪</div>
              Searching for lyrics...
            </div>
          ) : error || !lyrics ? (
            <div className="py-8 text-center" style={{ color: "rgba(255,255,255,0.3)" }}>
              <div className="text-2xl mb-2">😔</div>
              Lyrics not found for this track
            </div>
          ) : (
            <div className="space-y-1">
              {lines.map((line, i) => {
                const isEmpty = !line.trim();
                const isSection = /^\[.*\]$/.test(line.trim());
                return (
                  <p key={i}
                    className={`transition-all ${isEmpty ? "h-4" : ""}`}
                    style={{
                      fontSize: isSection ? "12px" : "16px",
                      fontWeight: isSection ? 700 : 500,
                      color: isSection ? "rgba(168,85,247,0.6)" : "rgba(255,255,255,0.7)",
                      lineHeight: "1.8",
                      letterSpacing: isSection ? "0.1em" : "0",
                      textTransform: isSection ? "uppercase" : "none",
                    }}>
                    {line || "\u00A0"}
                  </p>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Floating panel mode (for expanded mini player)
  return (
    <div className="fixed right-4 z-[10001] rounded-2xl overflow-hidden shadow-2xl"
      style={{ bottom: "120px", width: "380px", maxHeight: "480px", background: "rgba(16,14,28,0.98)", border: "1px solid rgba(168,85,247,0.15)", backdropFilter: "blur(24px)" }}>
      <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        <div className="flex items-center gap-2">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="2" strokeLinecap="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
          <span className="text-[15px] font-bold">Lyrics</span>
          {source && <span className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: "rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.3)" }}>{source}</span>}
        </div>
        <button onClick={onClose} className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/5">
          <svg width="12" height="12" viewBox="0 0 10 10" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5"><line x1="1" y1="1" x2="9" y2="9"/><line x1="9" y1="1" x2="1" y2="9"/></svg>
        </button>
      </div>

      <div ref={containerRef} className="overflow-y-auto pretty-scroll px-5 py-4" style={{ maxHeight: "420px" }}>
        {loading ? (
          <div className="py-8 text-center" style={{ color: "rgba(255,255,255,0.3)" }}>
            <div className="animate-pulse text-2xl mb-2">♪</div>
            Searching for lyrics...
          </div>
        ) : error || !lyrics ? (
          <div className="py-8 text-center" style={{ color: "rgba(255,255,255,0.3)" }}>
            <div className="text-2xl mb-2">😔</div>
            Lyrics not found
          </div>
        ) : (
          <div className="space-y-0.5">
            {lines.map((line, i) => {
              const isEmpty = !line.trim();
              const isSection = /^\[.*\]$/.test(line.trim());
              return (
                <p key={i}
                  className={`transition-all ${isEmpty ? "h-3" : ""}`}
                  style={{
                    fontSize: isSection ? "11px" : "14px",
                    fontWeight: isSection ? 700 : 400,
                    color: isSection ? "rgba(168,85,247,0.6)" : "rgba(255,255,255,0.65)",
                    lineHeight: "1.7",
                    letterSpacing: isSection ? "0.1em" : "0",
                    textTransform: isSection ? "uppercase" : "none",
                  }}>
                  {line || "\u00A0"}
                </p>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
});

LyricsPanel.displayName = "LyricsPanel";
export default LyricsPanel;
