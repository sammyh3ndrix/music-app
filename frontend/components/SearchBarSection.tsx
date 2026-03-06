"use client";
import { useState, type MutableRefObject, type RefObject, type FormEvent } from "react";
import type { TypeaheadItem, SearchMode, ScanStage } from "@/lib/searchReducer";
import dynamic from "next/dynamic";

const SoundScanSection = dynamic(() => import("@/components/SoundScanSection"), { ssr: false });

interface SearchBarSectionProps {
  query: string;
  focused: boolean;
  loading: boolean;
  showTypeahead: boolean;
  typeahead: TypeaheadItem[];
  typeaheadIndex: number;
  searchMode: SearchMode;
  theme: "dark" | "light";
  hasResults: boolean;
  searchError: string | null;
  searchHistory: string[];
  pinnedQueries: string[];
  audioIdFile: File | null;
  audioIdResult: any;
  audioIdLoading: boolean;
  isRecording: boolean;
  scanCountdown: number;
  scanStage: ScanStage;
  audioLevel: number;
  recordingStatus: string;
  scanModalOpen: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  audioIdRef: RefObject<HTMLInputElement | null>;
  scanCancelledRef: MutableRefObject<boolean>;
  mediaRecorderRef: MutableRefObject<any>;
  onSetQuery: (v: string) => void;
  onSetFocused: (v: boolean) => void;
  onSetShowTypeahead: (v: boolean) => void;
  onSetTheme: (v: any) => void;
  onSetAudioIdFile: (v: File | null) => void;
  onSetAudioIdResult: (v: any) => void;
  onSetRecordingStatus: (v: string) => void;
  onSetScanCountdown: (v: number) => void;
  onSetScanModalOpen: (v: boolean) => void;
  onSetIsRecording: (v: boolean) => void;
  onSetScanStage: (v: ScanStage) => void;
  onHandleSearch: (e: FormEvent) => void;
  onRunSearch: (q: string) => void;
  onIdentifyAudio: () => void;
  onPlayTrack: (t: any, opts?: any) => void;
  onOpenTrackAnalysis: (t: any) => void;
  onOpenArtistProfile: (id: string, name: string) => void;
  routerPush: (url: string) => void;
  // Typeahead track actions
  isLikedTrack?: (t: any) => boolean;
  onToggleLikeTrack?: (t: any) => void;
  onAddToQueue?: (t: any) => void;
  onOpenPlaylistPickerForTrack?: (t: any) => void;
}

export default function SearchBarSection(props: SearchBarSectionProps) {
  const {
    query, focused, loading, showTypeahead, typeahead, typeaheadIndex, theme,
    hasResults, searchError, searchHistory, pinnedQueries,
    audioIdFile, audioIdResult, audioIdLoading,
    isRecording, scanCountdown, scanStage, audioLevel, recordingStatus, scanModalOpen,
    inputRef, audioIdRef, scanCancelledRef, mediaRecorderRef,
    onSetQuery, onSetFocused, onSetShowTypeahead, onSetTheme,
    onSetAudioIdFile, onSetAudioIdResult,
    onSetRecordingStatus, onSetScanCountdown, onSetScanModalOpen, onSetIsRecording, onSetScanStage,
    onHandleSearch, onRunSearch, onIdentifyAudio, onPlayTrack, onOpenTrackAnalysis,
    routerPush,
    isLikedTrack, onToggleLikeTrack, onAddToQueue, onOpenPlaylistPickerForTrack,
  } = props;

  const [typeaheadMenu, setTypeaheadMenu] = useState<string | null>(null);

  return (
    <div className="px-5 pt-3 pb-3 sticky top-0 z-10" style={{ background: "rgba(12,10,24,0.95)", backdropFilter: "blur(12px)", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
      <form onSubmit={onHandleSearch}>
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl transition-all"
          style={{ background: "rgba(255,255,255,0.07)", border: focused ? "1px solid rgba(168,85,247,0.45)" : "1px solid rgba(255,255,255,0.12)", borderRadius: "14px", boxShadow: focused ? "0 0 30px rgba(168,85,247,0.2), inset 0 1px 0 rgba(255,255,255,0.05)" : "inset 0 1px 0 rgba(255,255,255,0.03)" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => { onSetQuery(e.target.value); onSetShowTypeahead(true); }}
            onFocus={() => { onSetFocused(true); if (query.trim()) onSetShowTypeahead(true); }}
            onBlur={() => onSetFocused(false)}
            placeholder="Ask Music anything... (press / to focus)"
            className="flex-1 py-3 bg-transparent focus:outline-none text-xl"
            style={{ color: "var(--fg)" }}
          />
          <button type="button" onClick={() => {
              if (!("webkitSpeechRecognition" in window || "SpeechRecognition" in window)) return;
              const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
              const rec = new SR();
              rec.lang = "en-US"; rec.continuous = false; rec.interimResults = false;
              rec.onresult = (e: any) => { const t = e.results[0][0].transcript; onSetQuery(t); onRunSearch(t); };
              rec.start();
            }}
            className="px-2 py-2 rounded-lg text-sm transition-all hover:brightness-110"
            style={{ background: "rgba(255,255,255,0.05)" }}
            title="Voice search"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg></button>
          <input ref={audioIdRef} type="file" accept="audio/*" className="hidden" onChange={(e) => { onSetAudioIdFile(e.target.files?.[0] || null); }} />
          <button type="button" onClick={() => audioIdRef.current?.click()}
            className="px-2 py-2 rounded-lg text-sm transition-all hover:brightness-110"
            style={{ background: audioIdFile ? "rgba(168,85,247,0.2)" : "rgba(255,255,255,0.05)" }}
            title="Audio ID - identify a song"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></button>
          <button type="button" onClick={() => onSetTheme((t: any) => t === "dark" ? "light" : "dark")}
            className="px-2 py-2 rounded-lg text-sm transition-all hover:brightness-110"
            style={{ background: "rgba(255,255,255,0.05)" }}
            title="Toggle theme">{theme === "dark" ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg> : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>}</button>
          <button type="submit" disabled={loading || !query.trim()}
            className="px-8 py-3.5 text-lg font-bold rounded-xl transition-all"
            style={{ background: query.trim() ? "linear-gradient(135deg, #a855f7, #7c3aed)" : "rgba(255,255,255,0.06)", color: "white", opacity: query.trim() ? 1 : 0.35, boxShadow: query.trim() ? "0 0 15px rgba(168,85,247,0.3)" : "none" }}>
            {loading ? "..." : "Ask"}
          </button>
        </div>
      </form>

      {/* Recent searches dropdown — shown when focused with empty query */}
      {focused && !query.trim() && searchHistory.length > 0 && !showTypeahead && (
        <div className="mt-2 rounded-2xl overflow-hidden animate-fade-up" style={{ background: "rgba(16,14,28,0.97)", border: "1px solid rgba(168,85,247,0.24)" }}>
          <div className="px-6 py-4 flex items-center justify-between" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
            <span className="text-[15px] font-bold uppercase tracking-widest" style={{ color: "rgba(168,85,247,0.8)" }}>Recent Searches</span>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { try { localStorage.removeItem("searchHistory"); localStorage.removeItem("searchHistoryMeta"); } catch {} onSetQuery(""); }}
              className="text-[15px] font-bold px-4 py-2 rounded-xl hover:bg-white/10 transition-all" style={{ color: "rgba(255,255,255,0.5)", border: "1px solid rgba(255,255,255,0.08)" }}>Clear All</button>
          </div>
          {searchHistory.slice(0, 8).map((h, i) => {
            const isProfile = h.toLowerCase().startsWith("artist profile ");
            const displayText = isProfile ? h.replace(/^artist profile /i, "") : h;
            // Load cached metadata (image, type) for richer display
            let meta: any = null;
            try { const allMeta = JSON.parse(localStorage.getItem("searchHistoryMeta") || "{}"); meta = allMeta[h] || null; } catch {}
            const image = meta?.image;
            const isSong = meta?.type === "track";

            return (
              <button key={`hist-${i}`} type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { onSetQuery(h); onSetFocused(false); onRunSearch(h); }}
                className="w-full text-left px-6 py-4 flex items-center gap-4 hover:bg-white/[0.06] transition-all"
                style={{ color: "rgba(255,255,255,0.9)", borderTop: i ? "1px solid rgba(255,255,255,0.04)" : "none" }}>
                {image ? (
                  <img src={image} alt="" className={`w-12 h-12 ${isProfile ? "rounded-full" : "rounded-xl"} object-cover shrink-0`} loading="lazy" />
                ) : isProfile ? (
                  <div className="w-12 h-12 rounded-full shrink-0 flex items-center justify-center" style={{ background: "rgba(168,85,247,0.18)" }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="rgba(168,85,247,0.8)" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                  </div>
                ) : isSong ? (
                  <div className="w-12 h-12 rounded-xl shrink-0 flex items-center justify-center" style={{ background: "rgba(168,85,247,0.12)" }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="rgba(168,85,247,0.7)" strokeWidth="2" strokeLinecap="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-xl shrink-0 flex items-center justify-center" style={{ background: "rgba(255,255,255,0.06)" }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2" strokeLinecap="round">
                      <polyline points="1,4 1,10 7,10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>
                    </svg>
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <span className="text-[20px] font-bold truncate block">{displayText}</span>
                  {isProfile && <span className="text-[13px]" style={{ color: "rgba(168,85,247,0.7)" }}>Artist profile</span>}
                  {isSong && meta?.artist && <span className="text-[13px] block truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{meta.artist}</span>}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Typeahead suggestions */}
      {focused && showTypeahead && typeahead.length > 0 && (
        <div className="mt-2 rounded-xl overflow-hidden animate-fade-up" style={{ background: "rgba(16,14,28,0.97)", border: "1px solid rgba(168,85,247,0.24)" }}>
          {typeahead.map((item, i) => {
            const isTrack = item.kind === "track";
            const trackPayload = isTrack ? {
              id: item.trackId,
              spotify_id: item.trackId,
              title: item.trackTitle || item.label,
              name: item.trackTitle || item.label,
              artist: item.trackArtist || item.sub || "",
              artwork: item.image,
              preview_url: item.previewUrl,
            } : null;
            const liked = isTrack && trackPayload && isLikedTrack ? isLikedTrack(trackPayload) : false;

            return (
              <div key={`${item.kind}-${item.label}-${i}`}
                className={`w-full text-left px-4 transition-all hover:bg-white/5 flex items-center gap-3 group ${typeaheadIndex === i ? "bg-white/10" : ""}`}
                style={{
                  color: "rgba(255,255,255,0.9)",
                  borderTop: i ? "1px solid rgba(255,255,255,0.05)" : "none",
                  paddingTop: item.kind === "profile" ? 20 : 10,
                  paddingBottom: item.kind === "profile" ? 20 : 10,
                  position: "relative",
                }}>
                {/* Clickable main area */}
                <button type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  className="flex items-center gap-3 flex-1 min-w-0 text-left"
                  onClick={() => {
                    onSetQuery(item.label);
                    onSetShowTypeahead(false);
                    setTypeaheadMenu(null);
                    if (item.kind === "profile") {
                      const open = (window as any).__openArtistProfile;
                      if (typeof open === "function") {
                        open(item.profileId, item.label);
                        return;
                      }
                      routerPush(`/search?q=${encodeURIComponent(`artist profile ${item.label}`)}`);
                      onRunSearch(`artist profile ${item.label}`);
                      return;
                    }
                    if (isTrack && trackPayload) {
                      onPlayTrack(trackPayload);
                      // Search for the track to show results in Auto tab
                      onRunSearch(item.label);
                      return;
                    }
                    onRunSearch(item.query || item.label);
                  }}>
                  {item.kind !== "text" ? (
                    item.image ? <img src={item.image} alt="" className={`${item.kind === "profile" ? "w-[72px] h-[72px] rounded-xl" : "w-9 h-9 rounded-md"} object-cover shrink-0`} loading="lazy" /> :
                    <div className={`${item.kind === "profile" ? "w-[72px] h-[72px] rounded-xl" : "w-9 h-9 rounded-md"} shrink-0 flex items-center justify-center`} style={{ background: "rgba(255,255,255,0.08)" }}>
                      <span style={{ fontSize: item.kind === "profile" ? 14 : 11, color: "rgba(255,255,255,0.6)" }}>{item.kind === "track" ? "♪" : "@"}</span>
                    </div>
                  ) : (
                    <div className="w-9 h-9 rounded-md shrink-0 flex items-center justify-center" style={{ background: "rgba(168,85,247,0.12)" }}>
                      <span style={{ fontSize: 11, color: "rgba(168,85,247,0.9)" }}>&#9834;</span>
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0"><div className={`${item.kind === "profile" ? "text-[20px]" : "text-[14px]"} font-semibold truncate`}>{item.label}</div>{item.kind === "profile" && (<span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold" style={{ background: "rgba(168,85,247,0.18)", color: "#d8b4fe", border: "1px solid rgba(168,85,247,0.35)" }}>Open Profile</span>)}</div>
                    <div className={`${item.kind === "profile" ? "text-[14px]" : "text-[12px]"} truncate`} style={{ color: item.kind === "profile" ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.55)" }}>
                      {item.kind === "text" ? "Quick search" : item.kind === "track" ? "Track match" : "Profile match"}{item.sub ? ` \u2022 ${item.sub}` : ""}
                    </div>
                  </div>
                </button>

                {/* Heart + Three-dot menu for track items */}
                {isTrack && trackPayload && (
                  <div className="flex items-center gap-1 shrink-0">
                    {/* Heart */}
                    <button type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => { e.stopPropagation(); if (onToggleLikeTrack) onToggleLikeTrack(trackPayload); }}
                      className="w-7 h-7 rounded-full flex items-center justify-center hover:scale-110 active:scale-90 transition-all"
                      style={{ color: liked ? "#f472b6" : "rgba(255,255,255,0.3)" }}
                      title={liked ? "Unlike" : "Like"}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill={liked ? "#f472b6" : "none"} stroke="currentColor" strokeWidth="2">
                        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                      </svg>
                    </button>
                    {/* Three-dot menu */}
                    <div className="relative">
                      <button type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={(e) => { e.stopPropagation(); setTypeaheadMenu(typeaheadMenu === item.trackId ? null : (item.trackId || null)); }}
                        className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/10 transition-all"
                        style={{ color: "rgba(255,255,255,0.4)" }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
                      </button>
                      {typeaheadMenu === item.trackId && (
                        <div className="absolute right-0 top-8 z-[60] w-56 rounded-xl py-1.5 shadow-2xl"
                          style={{ background: "rgba(22,20,30,0.98)", border: "1px solid rgba(255,255,255,0.08)", backdropFilter: "blur(24px)", boxShadow: "0 8px 40px rgba(0,0,0,0.6)" }}>
                          <button type="button" onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => { e.stopPropagation(); setTypeaheadMenu(null); if (onAddToQueue) onAddToQueue({ title: trackPayload.title, artist: trackPayload.artist, artwork: trackPayload.artwork, source: "user" }); }}
                            className="w-full text-left px-4 py-2.5 text-[14px] font-semibold flex items-center gap-2.5 hover:bg-white/[0.06] transition-all"
                            style={{ color: "rgba(255,255,255,0.85)" }}>
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            Queue It Up
                          </button>
                          <button type="button" onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => { e.stopPropagation(); setTypeaheadMenu(null); if (onToggleLikeTrack) onToggleLikeTrack(trackPayload); }}
                            className="w-full text-left px-4 py-2.5 text-[14px] font-semibold flex items-center gap-2.5 hover:bg-white/[0.06] transition-all"
                            style={{ color: "rgba(255,255,255,0.85)" }}>
                            <svg width="13" height="13" viewBox="0 0 24 24" fill={liked ? "#f472b6" : "none"} stroke="currentColor" strokeWidth="2"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                            {liked ? "Liked ❤" : "Drop a Like"}
                          </button>
                          <div className="my-1" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }} />
                          <button type="button" onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => { e.stopPropagation(); setTypeaheadMenu(null); onSetShowTypeahead(false); onOpenTrackAnalysis(trackPayload); }}
                            className="w-full text-left px-4 py-2.5 text-[14px] font-semibold flex items-center gap-2.5 hover:bg-white/[0.06] transition-all"
                            style={{ color: "rgba(255,255,255,0.85)" }}>
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
                            Deep Dive
                          </button>
                          <button type="button" onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => { e.stopPropagation(); setTypeaheadMenu(null); onSetShowTypeahead(false); onRunSearch(`songs like ${trackPayload.title} by ${trackPayload.artist}`); }}
                            className="w-full text-left px-4 py-2.5 text-[14px] font-semibold flex items-center gap-2.5 hover:bg-white/[0.06] transition-all"
                            style={{ color: "rgba(255,255,255,0.85)" }}>
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            Find Similar Vibes
                          </button>
                          {onOpenPlaylistPickerForTrack && (
                            <button type="button" onMouseDown={(e) => e.preventDefault()}
                              onClick={(e) => { e.stopPropagation(); setTypeaheadMenu(null); onSetShowTypeahead(false); onOpenPlaylistPickerForTrack({ id: trackPayload.id, name: trackPayload.title, artist: trackPayload.artist, artwork: trackPayload.artwork, uri: `spotify:track:${trackPayload.id}` }); }}
                              className="w-full text-left px-4 py-2.5 text-[14px] font-semibold flex items-center gap-2.5 hover:bg-white/[0.06] transition-all"
                              style={{ color: "rgba(255,255,255,0.85)" }}>
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14"/><rect x="3" y="3" width="18" height="18" rx="2"/></svg>
                              Stash in Playlist
                            </button>
                          )}
                          <div className="my-1" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }} />
                          <button type="button" onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => { e.stopPropagation(); setTypeaheadMenu(null); onSetShowTypeahead(false); const open = (window as any).__openArtistProfile; if (typeof open === "function") { open(undefined, trackPayload.artist); } else { onRunSearch(`artist profile ${trackPayload.artist}`); } }}
                            className="w-full text-left px-4 py-2.5 text-[14px] font-semibold flex items-center gap-2.5 hover:bg-white/[0.06] transition-all"
                            style={{ color: "rgba(255,255,255,0.85)" }}>
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                            Meet the Artist
                          </button>
                          <button type="button" onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => { e.stopPropagation(); setTypeaheadMenu(null); navigator.clipboard?.writeText(`${trackPayload.title} by ${trackPayload.artist}`); }}
                            className="w-full text-left px-4 py-2.5 text-[14px] font-semibold flex items-center gap-2.5 hover:bg-white/[0.06] transition-all"
                            style={{ color: "rgba(255,255,255,0.85)" }}>
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16,6 12,2 8,6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
                            Share
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const q = query.trim();
              if (!q) return;
              onSetShowTypeahead(false);
              setTypeaheadMenu(null);
              routerPush(`/search?q=${encodeURIComponent(q)}`);
              onRunSearch(q);
            }}
            className="w-full text-left px-4 py-3.5 text-[14px] font-bold transition-all hover:bg-white/5"
            style={{ color: "#c084fc", borderTop: "1px solid rgba(255,255,255,0.06)", background: "rgba(168,85,247,0.08)" }}
          >
            See everything for &quot;{query.trim()}&quot;
          </button>
        </div>
      )}

      {/* Audio ID result */}
      {audioIdFile && (
        <div className="mt-2 px-2 flex items-center gap-2">
          <span className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>🎵 {audioIdFile.name}</span>
          <button onClick={onIdentifyAudio} disabled={audioIdLoading}
            className="px-3 py-1 rounded-lg text-xs font-bold"
            style={{ background: "rgba(168,85,247,0.2)", color: "#a855f7", border: "1px solid rgba(168,85,247,0.3)" }}>
            {audioIdLoading ? "Identifying..." : "Identify Song"}</button>
          <button onClick={() => { onSetAudioIdFile(null); onSetAudioIdResult(null); }}
            className="text-xs px-2 py-1 rounded-lg" style={{ background: "rgba(255,255,255,0.05)" }}>&#10005;</button>
        </div>
      )}
      {audioIdResult?.identified && (
        <div className="mt-2 mx-2 p-3 rounded-xl flex items-center gap-3" style={{ background: "rgba(168,85,247,0.08)", border: "1px solid rgba(168,85,247,0.2)" }}>
          {audioIdResult.artwork_url && <img src={audioIdResult.artwork_url} alt="" className="w-12 h-12 rounded-lg" loading="lazy" />}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold">{audioIdResult.title}</p>
            <p className="text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>{audioIdResult.artist}</p>
          </div>
          <button onClick={() => onOpenTrackAnalysis({ title: audioIdResult.title, artist: audioIdResult.artist, artwork: audioIdResult.artwork_url })}
            className="px-3 py-1.5 rounded-lg text-xs font-bold" style={{ background: "rgba(168,85,247,0.2)", color: "#a855f7" }}>Analyze</button>
        </div>
      )}

      <SoundScanSection
        isRecording={isRecording}
        scanCountdown={scanCountdown}
        scanStage={scanStage}
        audioLevel={audioLevel}
        recordingStatus={recordingStatus}
        scanModalOpen={scanModalOpen}
        scanCancelledRef={scanCancelledRef}
        mediaRecorderRef={mediaRecorderRef}
        onSetRecordingStatus={onSetRecordingStatus}
        onSetScanCountdown={onSetScanCountdown}
        onSetScanModalOpen={onSetScanModalOpen}
        onSetIsRecording={onSetIsRecording}
        onSetScanStage={onSetScanStage}
      />

      {hasResults && searchError && (
        <div className="px-3 py-2 rounded-lg text-sm font-bold mt-2" style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.25)", color: "rgba(239,68,68,0.95)" }}>
          {searchError}
        </div>
      )}

      {/* Search history + pinned */}
      {!hasResults && !loading && (searchHistory.length > 0 || pinnedQueries.length > 0) && (
        <div className="flex gap-2 mt-2 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
          {pinnedQueries.map((h) => (
            <button key={`pin-${h}`} onClick={() => { onSetQuery(h); onRunSearch(h); }}
              className="shrink-0 px-3 py-1 rounded-full text-xs transition-all"
              style={{ background: "rgba(168,85,247,0.1)", border: "1px solid rgba(168,85,247,0.25)", color: "rgba(255,255,255,0.7)" }}>
              🎵 {h}
            </button>
          ))}
          {searchHistory.filter(h => !pinnedQueries.includes(h)).slice(0, 4).map((h) => (
            <button key={h} onClick={() => { onSetQuery(h); onRunSearch(h); }}
              className="shrink-0 px-3 py-1 rounded-full text-xs transition-all"
              style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.5)" }}>
              {h}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
