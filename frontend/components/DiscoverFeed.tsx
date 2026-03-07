"use client";
import { useRef, useState, useEffect } from "react";
import { getHistory, playInMiniPlayer, _searchAndPlay } from "./MiniPlayer";

interface DiscoverFeedProps {
  chipFade: boolean;
  activeSuggestions: string[];
  showMusicMap: boolean;
  tasteDNA: any;
  djMode: boolean;
  djVibe: string;
  djBuilding: boolean;
  moodRecs: any;
  dailyRecs: any[];
  dailyAlbums: any[];
  dailyArtists: any[];
  trySomethingNew: any[];
  crossTrending: any;
  trendingPlatformFilter: string;
  youtubePreviews: any[];
  youtubeNowPlaying: any;
  playingPreview: string | null;
  isLikedTrack: (t: any) => boolean;
  isLikedAlbum: (a: any) => boolean;
  onChip: (chip: string) => void;
  onSearch: (q: string) => void;
  onPlayTrack: (t: any) => void;
  onOpenTrackAnalysis: (t: any) => void;
  onToggleLikeTrack: (t: any) => void;
  onToggleLikeAlbum: (a: any) => void;
  onAddToQueue: (t: any) => void;
  onOpenAlbumTracks: (name: string, artist: string, spotifyId?: string) => void;
  onOpenArtistProfile: (id: string, name: string) => void;
  onSetShowMusicMap: (v: boolean) => void;
  onSetDjMode: (v: boolean) => void;
  onSetDjVibe: (v: string) => void;
  onHandleDjMode: () => void;
  onSetTrendingPlatformFilter: (v: string) => void;
  onSetYoutubeNowPlaying: (v: any) => void;
  onPlayInMiniPlayer: (videoId: string, title: string, channel: string, thumbnail: string) => void;
}

export default function DiscoverFeed(props: DiscoverFeedProps) {
  const {
    chipFade, activeSuggestions, showMusicMap, tasteDNA, djMode, djVibe, djBuilding,
    moodRecs, dailyRecs, dailyAlbums, dailyArtists, trySomethingNew,
    crossTrending, trendingPlatformFilter, youtubePreviews, youtubeNowPlaying,
    playingPreview, isLikedTrack, isLikedAlbum,
    onChip, onSearch, onPlayTrack, onOpenTrackAnalysis, onToggleLikeTrack,
    onToggleLikeAlbum, onAddToQueue, onOpenAlbumTracks, onOpenArtistProfile,
    onSetShowMusicMap, onSetDjMode, onSetDjVibe, onHandleDjMode,
    onSetTrendingPlatformFilter, onSetYoutubeNowPlaying, onPlayInMiniPlayer,
  } = props;

  const recRailRef = useRef<HTMLDivElement>(null);
  const albumRailRef = useRef<HTMLDivElement>(null);
  const artistRailRef = useRef<HTMLDivElement>(null);
  const tryNewRailRef = useRef<HTMLDivElement>(null);
  const historyRailRef = useRef<HTMLDivElement>(null);
  const youtubeRailRef = useRef<HTMLDivElement>(null);
  const [recentHistory, setRecentHistory] = useState<any[]>([]);
  const [youtubeCanScrollLeft, setYoutubeCanScrollLeft] = useState(false);
  const [youtubeCanScrollRight, setYoutubeCanScrollRight] = useState(false);

  // Poll history from MiniPlayer module
  useEffect(() => {
    const update = () => setRecentHistory(getHistory().slice(0, 20));
    update();
    const iv = setInterval(update, 5000);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    const rail = youtubeRailRef.current;
    if (!rail || youtubePreviews.length === 0) {
      setYoutubeCanScrollLeft(false);
      setYoutubeCanScrollRight(false);
      return;
    }

    const updateScrollState = () => {
      const maxLeft = rail.scrollWidth - rail.clientWidth;
      setYoutubeCanScrollLeft(rail.scrollLeft > 4);
      setYoutubeCanScrollRight(rail.scrollLeft < maxLeft - 4);
    };

    updateScrollState();
    rail.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);

    return () => {
      rail.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
    };
  }, [youtubePreviews]);

  const normalizePlatformId = (raw: any): "spotify" | "apple_music" | "youtube" | null => {
    const v = String(raw || "").trim().toLowerCase();
    if (!v) return null;
    if (["spotify", "sp", "spotify_music"].includes(v)) return "spotify";
    if (["apple", "applemusic", "apple_music", "itunes"].includes(v)) return "apple_music";
    if (["youtube", "yt", "youtube_music", "youtubemusic"].includes(v)) return "youtube";
    return null;
  };

  const getTrackPlatforms = (track: any): Array<"spotify" | "apple_music" | "youtube"> => {
    const direct = Array.isArray(track?.platforms) ? track.platforms : [];
    const normalized = direct.map(normalizePlatformId).filter(Boolean) as Array<"spotify" | "apple_music" | "youtube">;

    if (normalized.length > 0) return Array.from(new Set(normalized));

    const inferred: Array<"spotify" | "apple_music" | "youtube"> = [];
    const platformFromSingle = normalizePlatformId(track?.platform);
    if (platformFromSingle) inferred.push(platformFromSingle);

    const urls = track?.urls && typeof track.urls === "object" ? track.urls : {};
    Object.keys(urls).forEach((k) => {
      const p = normalizePlatformId(k);
      if (p) inferred.push(p);
    });

    if (track?.spotify_id || track?.preview_url) inferred.push("spotify");

    return Array.from(new Set(inferred));
  };

  return (
    <div className="flex-1 h-full flex flex-col items-center justify-start px-12 py-10 text-center animate-fade-up">
      <p className="text-sm mb-3" style={{ color: "rgba(255,255,255,0.4)" }}>Quick actions</p>
      <div className="w-full max-w-3xl mb-3">
        <div className={"flex flex-col items-center gap-2.5 transition-opacity duration-300 " + (chipFade ? "opacity-100" : "opacity-0")} style={{ minHeight: "88px" }}>
          {/* Row 1: 3 pills */}
          <div className="flex justify-center gap-2">
            {activeSuggestions.slice(0, 3).map((chip) => (
              <button key={chip} onClick={() => onChip(chip)}
                className="suggestion-pill px-5 py-2 rounded-full text-sm font-semibold transition-all hover:scale-[1.06] hover:brightness-125 whitespace-nowrap"
                style={{ background: "rgba(168,85,247,0.10)", border: "1px solid rgba(168,85,247,0.3)", color: "rgba(255,255,255,0.85)" }}>
                {chip}
              </button>
            ))}
          </div>
          {/* Row 2: 3 pills */}
          <div className="flex justify-center gap-2">
            {activeSuggestions.slice(3, 6).map((chip) => (
              <button key={chip} onClick={() => onChip(chip)}
                className="suggestion-pill px-5 py-2 rounded-full text-sm font-semibold transition-all hover:scale-[1.06] hover:brightness-125 whitespace-nowrap"
                style={{ background: "rgba(168,85,247,0.10)", border: "1px solid rgba(168,85,247,0.3)", color: "rgba(255,255,255,0.85)" }}>
                {chip}
              </button>
            ))}
          </div>
        </div>
      </div>

      {showMusicMap && tasteDNA && (
        <div className="mb-10 rounded-2xl p-5 relative overflow-hidden animate-in fade-in duration-500" style={{ background: "rgba(12,10,24,0.95)", border: "1px solid rgba(168,85,247,0.15)", minHeight: "320px" }}>
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-bold">Your Sound DNA</h3>
            <button onClick={() => onSetShowMusicMap(false)} className="text-xs px-3 py-1 rounded-full" style={{ background: "rgba(255,255,255,0.05)" }}>Close</button>
          </div>
          <div className="relative w-full" style={{ height: "280px" }}>
            {tasteDNA.topGenres?.slice(0, 5).map((genre: string, gi: number) => {
              const colors = ["#a855f7","#22c55e","#3b82f6","#f59e0b","#ef4444"];
              const angle = (gi / 5) * Math.PI * 2 - Math.PI / 2;
              const cx = 50 + Math.cos(angle) * 35;
              const cy = 50 + Math.sin(angle) * 35;
              return (
                <div key={genre}>
                  <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 0 }}>
                    <line x1="50%" y1="50%" x2={`${cx}%`} y2={`${cy}%`} stroke={colors[gi]} strokeWidth="1" opacity="0.2" />
                  </svg>
                  <button onClick={() => onSearch(`${genre} artists`)}
                    className="absolute map-node-pulse flex items-center justify-center rounded-full cursor-pointer transition-all hover:scale-125 hover:z-10"
                    style={{ left: `${cx}%`, top: `${cy}%`, transform: "translate(-50%, -50%)", width: "70px", height: "70px", background: `${colors[gi]}20`, border: `2px solid ${colors[gi]}50`, animationDelay: `${gi * 0.5}s`, zIndex: 1 }}>
                    <span className="text-[10px] font-bold text-center leading-tight px-1" style={{ color: colors[gi] }}>{genre}</span>
                  </button>
                </div>
              );
            })}
            <div className="absolute rounded-full flex items-center justify-center"
              style={{ left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: "50px", height: "50px", background: "rgba(168,85,247,0.3)", border: "2px solid rgba(168,85,247,0.6)", zIndex: 2 }}>
              <span className="text-xs font-black" style={{ color: "#a855f7" }}>YOU</span>
            </div>
            {Array.from({ length: 15 }, (_, si) => (
              <div key={`star-${si}`} className="absolute rounded-full" style={{ width: "2px", height: "2px", background: "rgba(255,255,255,0.2)", left: `${10 + Math.random() * 80}%`, top: `${10 + Math.random() * 80}%` }} />
            ))}
          </div>
        </div>
      )}

      {/* AI DJ slide-up panel */}
      <div className="fixed left-0 right-0 bottom-0 transition-all duration-700 ease-out"
        style={{
          transform: djMode ? "translateY(0)" : "translateY(100%)",
          opacity: djMode ? 1 : 0,
          zIndex: 9999,
          pointerEvents: djMode ? "auto" : "none",
        }}>
        <div className="max-w-3xl mx-auto px-6 pb-8">
          <div className="rounded-2xl p-6 dj-gradient" style={{ border: "1px solid rgba(34,197,94,0.2)", boxShadow: "0 -10px 60px rgba(0,0,0,0.5), 0 0 40px rgba(34,197,94,0.1)", backdropFilter: "blur(20px)" }}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>
                AI DJ Mode
              </h3>
              <button onClick={() => onSetDjMode(false)} className="text-xs px-3 py-1.5 rounded-full transition-all hover:scale-105" style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)" }}>Close</button>
            </div>
            <p className="text-sm mb-4" style={{ color: "rgba(255,255,255,0.5)" }}>Describe a vibe and I'll build you a mix</p>
            <div className="flex gap-2 mb-4"
              style={{
                background: "rgba(20,20,25,0.98)",
                border: "1px solid rgba(34,197,94,0.25)",
                borderRadius: "18px",
                padding: "6px",
              }}>
              <input value={djVibe} onChange={(e) => onSetDjVibe(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && onHandleDjMode()}
                placeholder="Sunday morning cooking breakfast..."
                className="flex-1 px-5 py-4 bg-transparent focus:outline-none"
                style={{ color: "var(--fg)", fontSize: "16px" }}
                autoFocus={djMode} />
              <button onClick={onHandleDjMode} disabled={djBuilding}
                className="px-6 py-3.5 text-sm font-bold rounded-xl transition-all hover:scale-105"
                style={{ background: "rgba(34,197,94,0.2)", border: "1px solid rgba(34,197,94,0.3)", color: "#22c55e" }}>
                {djBuilding ? "Mixing..." : "Mix"}
              </button>
            </div>
            <div className="flex gap-2 flex-wrap">
              {["Late night drive", "Coffee shop vibes", "Gym energy", "Rainy day chill", "House party", "Focus mode"].map(v => (
                <button key={v} onClick={() => onSetDjVibe(v)}
                  className="px-3 py-1.5 rounded-full text-xs font-bold transition-all hover:scale-105"
                  style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>{v}</button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Mood-Aware Recommendations */}
      {moodRecs?.tracks?.length > 0 && (
        <div className="w-full mb-8 pt-6" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
          <div className="flex items-center justify-between mb-4 px-2">
            <h3 className="text-lg font-bold flex items-center gap-2" style={{ color: "rgba(255,255,255,0.7)" }}>
              <span style={{ color: "#3b82f6" }}>🎯</span> {moodRecs.mood?.context || "For You Right Now"}
            </h3>
            <span className="text-xs" style={{ color: "rgba(255,255,255,0.35)" }}>{moodRecs.mood?.description}</span>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2 pretty-horizontal-scroll" style={{ scrollbarWidth: "thin" }}>
            {moodRecs.tracks.slice(0, 15).map((t: any, i: number) => (
              <div key={`mood-${i}`} className="shrink-0 w-[170px] rounded-xl p-3 cursor-pointer transition-all hover:brightness-110"
                style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}
                onClick={() => onPlayTrack({ id: t.spotify_id || t.id, spotify_id: t.spotify_id || t.id, title: t.title || t.name, name: t.title || t.name, artist: t.artist, artwork: t.artwork || t.image, preview_url: t.preview_url })}>
                {t.artwork && <img src={t.artwork} alt="" className="w-full aspect-square rounded-lg mb-2" loading="lazy" />}
                <p className="text-xs font-bold truncate">{t.title}</p>
                <p className="text-[10px] truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{t.artist}</p>
                <div className="mt-2 flex gap-1.5">
                  <button onClick={(e) => { e.stopPropagation(); onPlayTrack({ id: t.spotify_id || t.id, spotify_id: t.spotify_id || t.id, title: t.title || t.name, name: t.title || t.name, artist: t.artist, artwork: t.artwork || t.image, preview_url: t.preview_url }); onOpenTrackAnalysis({ id: t.spotify_id || t.id, title: t.title || t.name, artist: t.artist, artwork: t.artwork || t.image, preview_url: t.preview_url }); }}
                    className="text-[10px] px-2 py-1 rounded-md flex-1"
                    style={{ background: "rgba(168,85,247,0.1)", border: "1px solid rgba(168,85,247,0.25)", color: "var(--accent)" }}>
                    Analyze
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); onToggleLikeTrack({ id: t.spotify_id || t.id, title: t.title || t.name, artist: t.artist, artwork: t.artwork || t.image }); }}
                    className="text-[12px] px-2 py-1 rounded-md"
                    style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: isLikedTrack({ id: t.spotify_id || t.id, title: t.title || t.name, artist: t.artist }) ? "#f472b6" : "rgba(255,255,255,0.75)" }}>
                    {isLikedTrack({ id: t.spotify_id || t.id, title: t.title || t.name, artist: t.artist }) ? "\u2665" : "\u2661"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recently Played */}
      {(
        <div className="w-full mt-auto pt-10" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
          <div className="flex items-center justify-between mb-4 px-2">
            <h3 className="text-lg font-bold flex items-center gap-2" style={{ color: "rgba(255,255,255,0.7)" }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg>
              Recently Played
            </h3>
            <div className="flex gap-1.5">
              <button onClick={() => historyRailRef.current?.scrollBy({ left: -260, behavior: "smooth" })}
                className="w-6 h-6 rounded-full text-xs flex items-center justify-center"
                style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>{"\u2039"}</button>
              <button onClick={() => historyRailRef.current?.scrollBy({ left: 260, behavior: "smooth" })}
                className="w-6 h-6 rounded-full text-xs flex items-center justify-center"
                style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>{"\u203A"}</button>
            </div>
          </div>
          <div ref={historyRailRef} className="flex gap-3 overflow-x-auto pb-3 pretty-scroll" style={{ scrollSnapType: "x mandatory", scrollBehavior: "smooth" }}>
            {recentHistory.length === 0 ? (
              <div
                className="shrink-0 rounded-xl p-4 text-left"
                style={{
                  minWidth: "320px",
                  scrollSnapAlign: "start",
                  background: "rgba(255,255,255,0.03)",
                  border: "1px solid rgba(255,255,255,0.06)",
                  color: "rgba(255,255,255,0.6)",
                }}
              >
                No recent tracks yet — play something to start your history.
              </div>
            ) : recentHistory.map((h, i) => (
              <div key={`hist-${h.videoId || h.title}-${i}`}
                className="shrink-0 rounded-xl overflow-hidden cursor-pointer group transition-all hover:scale-[1.03] hover:shadow-lg"
                style={{ width: "160px", scrollSnapAlign: "start", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}
                onClick={() => { if (h.videoId) playInMiniPlayer(h.videoId, h.title, h.artist, h.artwork); else _searchAndPlay(h.title, h.artist, h.artwork); }}>
                <div className="relative">
                  {h.artwork ? (
                    <img src={h.artwork} alt="" className="w-full aspect-square object-cover" loading="lazy" />
                  ) : (
                    <div className="w-full aspect-square flex items-center justify-center" style={{ background: "linear-gradient(135deg, rgba(168,85,247,0.15), rgba(139,92,246,0.08))" }}>
                      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="1.5"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-all flex items-center justify-center">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="white" className="opacity-0 group-hover:opacity-100 transition-opacity drop-shadow-lg"><polygon points="7,3 21,12 7,21"/></svg>
                  </div>
                </div>
                <div className="p-2.5">
                  <div className="text-[13px] font-semibold truncate">{h.title}</div>
                  <div className="text-[11px] truncate" style={{ color: "rgba(255,255,255,0.35)" }}>{h.artist}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recommended Songs carousel */}
      {dailyRecs.length > 0 && (
        <div className="w-full mt-auto pt-10" style={{ borderTop: "1px solid rgba(255,255,255,0.10)" }}>
          <div className="flex items-center justify-between mb-4 px-2">
            <h3 className="text-lg font-bold" style={{ color: "rgba(255,255,255,0.7)" }}>Fresh Drops For You</h3>
            <div className="flex gap-1.5">
              <button onClick={() => recRailRef.current?.scrollBy({ left: -260, behavior: "smooth" })}
                className="w-6 h-6 rounded-full text-xs flex items-center justify-center"
                style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>{"\u2039"}</button>
              <button onClick={() => recRailRef.current?.scrollBy({ left: 260, behavior: "smooth" })}
                className="w-6 h-6 rounded-full text-xs flex items-center justify-center"
                style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>{"\u203A"}</button>
            </div>
          </div>
          <div ref={recRailRef} className="flex gap-4 overflow-x-auto pb-4 pretty-horizontal-scroll" style={{ scrollbarWidth: "thin" }}>
            {dailyRecs.slice(0, 8).map((t: any, i: number) => (
              <div key={`${t.id || t.title}-${i}`} className="shrink-0 w-[248px] rounded-xl p-3.5 transition-all hover:brightness-110 cursor-pointer"
                style={{ background: playingPreview === (t.spotify_id || t.id) ? "rgba(168,85,247,0.12)" : "rgba(255,255,255,0.03)", border: playingPreview === (t.spotify_id || t.id) ? "1px solid rgba(168,85,247,0.3)" : "1px solid rgba(255,255,255,0.08)" }}
                onClick={() => onPlayTrack({ id: t.spotify_id || t.id, title: t.title || t.name, artist: t.artist, artwork: t.artwork || t.image || t.album?.images?.[0]?.url || t.artwork_url, preview_url: t.preview_url })}>
                <div className="flex items-center gap-2.5 mb-2">
                  <div className="relative group/play shrink-0">
                    <img src={t.artwork || t.image || t.album?.images?.[0]?.url || t.artwork_url || ""} onError={(e) => { (e.target as HTMLImageElement).style.display="none"; }} alt=""
                      className="w-12 h-12 rounded-lg object-cover" />
                    <div className="absolute inset-0 rounded-lg flex items-center justify-center opacity-0 group-hover/play:opacity-100 transition-all" style={{ background: "rgba(0,0,0,0.4)" }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="white"><polygon points="8,5 19,12 8,19"/></svg>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{t.title || t.name}</div>
                    <div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{t.artist}</div>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button onClick={(e) => { e.stopPropagation(); onPlayTrack({ id: t.spotify_id || t.id, title: t.title || t.name, artist: t.artist, artwork: t.artwork || t.image || t.album?.images?.[0]?.url || t.artwork_url, preview_url: t.preview_url }); onOpenTrackAnalysis({ id: t.spotify_id || t.id, title: (t.title || t.name), artist: t.artist, artwork: t.artwork || t.image || t.album?.images?.[0]?.url || t.artwork_url, preview_url: t.preview_url }); }}
                    className="text-[10px] px-2 py-1 rounded-md flex-1"
                    style={{ background: "rgba(168,85,247,0.1)", border: "1px solid rgba(168,85,247,0.25)", color: "var(--accent)" }}>Analyze</button>
                  <button onClick={(e) => { e.stopPropagation(); onAddToQueue({ title: t.title || t.name, artist: t.artist, artwork: t.artwork || t.image || t.album?.images?.[0]?.url, source: "user" }); }}
                    className="text-[10px] px-2 py-1 rounded-md flex-1"
                    style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}>+ Queue</button>
                  <button onClick={(e) => { e.stopPropagation(); onToggleLikeTrack({ id: t.spotify_id || t.id, title: t.title || t.name, artist: t.artist, artwork: t.artwork || t.image || t.album?.images?.[0]?.url || t.artwork_url }); }}
                    className="text-[12px] px-2 py-1 rounded-md"
                    style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: isLikedTrack({ id: t.spotify_id || t.id, title: t.title || t.name, artist: t.artist }) ? "#f472b6" : "rgba(255,255,255,0.75)" }}>
                    {isLikedTrack({ id: t.spotify_id || t.id, title: t.title || t.name, artist: t.artist }) ? "\u2665" : "\u2661"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Albums You Slept On */}
      {dailyAlbums.length > 0 && (
        <div className="w-full mt-10 pt-7" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
          <div className="flex items-center justify-between mb-4 px-2">
            <h3 className="text-lg font-bold" style={{ color: "rgba(255,255,255,0.7)" }}>Albums You Slept On</h3>
            <div className="flex gap-1.5">
              <button onClick={() => albumRailRef.current?.scrollBy({ left: -260, behavior: "smooth" })}
                className="w-7 h-7 rounded-full text-xs flex items-center justify-center"
                style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>&#8249;</button>
              <button onClick={() => albumRailRef.current?.scrollBy({ left: 260, behavior: "smooth" })}
                className="w-7 h-7 rounded-full text-xs flex items-center justify-center"
                style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>&#8250;</button>
            </div>
          </div>
          <div ref={albumRailRef} className="flex gap-4 overflow-x-auto pb-4 pretty-horizontal-scroll" style={{ scrollbarWidth: "thin" }}>
            {dailyAlbums.slice(0, 8).map((a: any, i: number) => (
              <div key={`album-${a.name}-${i}`} className="shrink-0 w-[248px] rounded-xl p-3.5 transition-all hover:brightness-110 cursor-pointer"
                style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}
                onClick={() => onOpenAlbumTracks(a.name, a.artist, a.spotify_id)}>
                <div className="relative group/album">
                  {a.artwork && <img src={a.artwork} alt="" className="w-full h-[140px] rounded-lg object-cover mb-2" onError={(e) => { (e.target as HTMLImageElement).style.display="none"; }} />}
                  <button onClick={(e) => { e.stopPropagation(); onOpenAlbumTracks(a.name, a.artist, a.spotify_id); }}
                    className="absolute bottom-4 right-2 w-12 h-12 rounded-full flex items-center justify-center opacity-0 group-hover/album:opacity-100 translate-y-2 group-hover/album:translate-y-0 transition-all duration-200 shadow-xl hover:scale-105"
                    style={{ background: "linear-gradient(135deg, #a855f7, #7c3aed)", boxShadow: "0 4px 15px rgba(168,85,247,0.4)" }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><polygon points="8,5 19,12 8,19"/></svg>
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold truncate">{a.name}</div>
                  <button onClick={(e)=>{e.stopPropagation(); onToggleLikeAlbum(a);}} className="px-1 text-[15px]" title="Like album" style={{ color: isLikedAlbum(a) ? "#f472b6" : "rgba(255,255,255,0.6)" }}>
                    {isLikedAlbum(a) ? "\u2665" : "\u2661"}
                  </button>
                </div>
                <div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{a.artist}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Artists In Your Orbit */}
      {dailyArtists.length > 0 && (
        <div className="w-full mt-10 pt-7" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
          <div className="flex items-center justify-between mb-4 px-2">
            <h3 className="text-lg font-bold" style={{ color: "rgba(255,255,255,0.7)" }}>Artists In Your Orbit</h3>
            <div className="flex gap-1.5">
              <button onClick={() => artistRailRef.current?.scrollBy({ left: -260, behavior: "smooth" })}
                className="w-7 h-7 rounded-full text-xs flex items-center justify-center"
                style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>&#8249;</button>
              <button onClick={() => artistRailRef.current?.scrollBy({ left: 260, behavior: "smooth" })}
                className="w-7 h-7 rounded-full text-xs flex items-center justify-center"
                style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>&#8250;</button>
            </div>
          </div>
          <div ref={artistRailRef} className="flex gap-4 overflow-x-auto pb-4 pretty-horizontal-scroll" style={{ scrollbarWidth: "thin" }}>
            {dailyArtists.slice(0, 8).map((a: any, i: number) => (
              <div key={`artist-${a.name || a.id}-${i}`} className="shrink-0 w-[248px] rounded-xl p-3.5 text-center transition-all hover:brightness-110 cursor-pointer"
                style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}
                onClick={() => onOpenArtistProfile(a.id, a.name)}>
                {(a.images?.[0]?.url || a.image) && <img src={a.images?.[0]?.url || a.image} alt="" className="w-24 h-24 rounded-full mx-auto mb-2.5 object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display="none"; }} />}
                <div className="text-sm font-bold truncate">{a.name}</div>
                <div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{(a.genres || []).slice(0, 2).join(", ") || "Artist"}</div>
                <div className="mt-2 flex gap-1 justify-center">
                  <button onClick={(e) => { e.stopPropagation(); onOpenArtistProfile(a.id, a.name); }}
                    className="px-2 py-1 rounded-md text-xs"
                    style={{ background: "rgba(168,85,247,0.1)", border: "1px solid rgba(168,85,247,0.25)", color: "var(--accent)" }}>Explore</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Music Map Constellation - inline */}
      {tasteDNA && tasteDNA.topGenres?.length > 0 && (
        <div className="w-full mt-6 pt-5 mb-2" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
          <h3 className="text-lg font-bold mb-4 px-2 flex items-center gap-2" style={{ color: "rgba(255,255,255,0.7)" }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="1.5"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="5" r="1.5"/><circle cx="19" cy="5" r="1.5"/><circle cx="5" cy="19" r="1.5"/><circle cx="19" cy="19" r="1.5"/><line x1="12" y1="9" x2="5" y2="6.5" opacity="0.4"/><line x1="15" y1="12" x2="19" y2="5" opacity="0.4"/><line x1="12" y1="15" x2="5" y2="19" opacity="0.4"/><line x1="15" y1="14" x2="19" y2="19" opacity="0.4"/></svg>
            Your Music Constellation
          </h3>
          <div className="relative w-full rounded-2xl overflow-hidden" style={{ height: "400px", background: "radial-gradient(ellipse at center, rgba(168,85,247,0.06) 0%, rgba(8,6,18,0.98) 60%)", border: "1px solid rgba(168,85,247,0.12)" }}>

            {/* Stellated Polyhedron Wireframe */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 200 200" style={{ zIndex: 0 }}>
              <defs>
                <radialGradient id="polyGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#a855f7" stopOpacity="0.15"/>
                  <stop offset="100%" stopColor="#a855f7" stopOpacity="0"/>
                </radialGradient>
                <filter id="wireGlow"><feGaussianBlur stdDeviation="1.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
              </defs>

              {/* Background glow */}
              <circle cx="100" cy="100" r="80" fill="url(#polyGlow)"/>

              {/* OUTER SHELL - icosahedron vertices projected to 2D */}
              {(() => {
                const outer = [
                  [100,18],[145,35],[160,82],[145,130],[118,158],
                  [82,158],[55,130],[40,82],[55,35],[100,65],
                  [130,75],[130,110],[100,135],[70,110],[70,75],
                  [100,48],[120,55],[135,95],[110,140],[90,140],
                  [65,95],[80,55],[100,100]
                ];
                const edges: [number,number][] = [
                  [0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,0],
                  [0,9],[1,10],[2,11],[3,12],[4,13],[5,13],[6,14],[7,14],[8,9],
                  [9,10],[10,11],[11,12],[12,13],[13,14],[14,9],
                  [0,15],[1,16],[2,17],[3,18],[4,19],[5,20],[6,20],[7,21],[8,15],
                  [15,16],[16,17],[17,18],[18,19],[19,20],[20,21],[21,15],
                  [9,22],[10,22],[11,22],[12,22],[13,22],[14,22],
                  [15,22],[16,22],[17,22],[18,22],[19,22],[20,22],[21,22],
                  [0,12],[1,13],[2,14],[3,9],[4,10],[5,11],[6,9],[7,10],[8,11],
                  [0,16],[1,17],[2,18],[3,19],[4,20],[5,21],[6,15],[7,16],[8,17],
                  [15,10],[16,11],[17,12],[18,13],[19,14],[20,9],[21,10],
                  [0,22],[1,22],[2,22],[3,22],[4,22],[5,22],[6,22],[7,22],[8,22],
                ];
                const colors = ["rgba(168,85,247,","rgba(120,100,200,","rgba(80,70,160,","rgba(59,130,246,"];
                return (
                  <g>
                    {edges.map(([a,b], i) => {
                      const depth = (a >= 15 || b >= 15) ? (a >= 22 || b >= 22 ? 3 : 2) : (a >= 9 || b >= 9) ? 1 : 0;
                      const opBase = [0.55, 0.4, 0.3, 0.2][depth];
                      const w = [2.5, 1.8, 1.2, 0.8][depth];
                      const c = colors[depth];
                      const dur = 4 + (i % 7) * 0.8;
                      const dashDur = 6 + (i % 5) * 1.2;
                      return (
                        <line key={`e${i}`} x1={outer[a][0]} y1={outer[a][1]} x2={outer[b][0]} y2={outer[b][1]}
                          stroke={`${c}${opBase})`} strokeWidth={w}
                          filter={depth === 0 ? "url(#wireGlow)" : undefined}>
                          <animate attributeName="opacity" values={`${opBase};${opBase*2.5};${opBase};${opBase*0.4};${opBase}`} dur={`${dur}s`} repeatCount="indefinite"/>
                          <animate attributeName="stroke-dasharray" values={`0,300;${40+i%30},${10+i%15};0,300`} dur={`${dashDur}s`} repeatCount="indefinite"/>
                        </line>
                      );
                    })}
                    {outer.map(([x,y], i) => {
                      const isOuter = i < 9;
                      const isCenter = i === 22;
                      const r = isCenter ? 0 : isOuter ? 3 : i < 15 ? 2.5 : 1.8;
                      const c = isOuter ? "#a855f7" : i < 15 ? "#7c6bc4" : "#5046a0";
                      if (isCenter) return null;
                      return (
                        <g key={`n${i}`}>
                          <circle cx={x} cy={y} r={r * 2.5} fill={`${c}15`}>
                            <animate attributeName="r" values={`${r*2};${r*3.5};${r*2}`} dur={`${2.5 + i%4 * 0.5}s`} repeatCount="indefinite"/>
                          </circle>
                          <circle cx={x} cy={y} r={r} fill={c} opacity={isOuter ? 0.9 : 0.5}>
                            <animate attributeName="opacity" values={`${isOuter?0.9:0.5};${isOuter?1:0.8};${isOuter?0.9:0.5}`} dur={`${3 + i%3}s`} repeatCount="indefinite"/>
                          </circle>
                        </g>
                      );
                    })}
                  </g>
                );
              })()}
            </svg>

            {/* Genre nodes */}
            {tasteDNA.topGenres.slice(0, 5).map((genre: string, gi: number) => {
              const colors = ["#a855f7","#22c55e","#3b82f6","#f59e0b","#ef4444"];
              const n = Math.min(5, tasteDNA.topGenres.length);
              const angle = (gi / n) * Math.PI * 2 - Math.PI / 2;
              const cx = 50 + Math.cos(angle) * 33;
              const cy = 50 + Math.sin(angle) * 33;
              const color = colors[gi];
              return (
                <button key={`node-${genre}`} onClick={() => onSearch(`${genre} artists`)}
                  className="absolute constellation-node flex flex-col items-center justify-center rounded-full cursor-pointer transition-all hover:scale-130 hover:z-20"
                  style={{ "--node-color": color, left: `${cx}%`, top: `${cy}%`, transform: "translate(-50%, -50%)", width: "85px", height: "85px", background: `radial-gradient(circle, ${color}20 0%, ${color}08 70%, transparent 100%)`, border: `1.5px solid ${color}40`, animationDelay: `${gi * 0.7}s`, zIndex: 1 } as any}>
                  <span className="text-xs font-bold text-center leading-tight" style={{ color, textShadow: `0 0 10px ${color}60` }}>{genre}</span>
                  <span className="text-[9px] mt-0.5 font-semibold" style={{ color: `${color}80` }}>explore</span>
                </button>
              );
            })}

            {/* Lines connecting genre nodes + center */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 2 }}>
              {tasteDNA.topGenres.slice(0, 5).map((_g: string, gi: number) => {
                const colors = ["#a855f7","#22c55e","#3b82f6","#f59e0b","#ef4444"];
                const n = Math.min(5, tasteDNA.topGenres.length);
                const a1 = (gi / n) * Math.PI * 2 - Math.PI / 2;
                const x1 = 50 + Math.cos(a1) * 33;
                const y1 = 50 + Math.sin(a1) * 33;
                return (
                  <g key={`nlines-${gi}`}>
                    <line x1={`${x1}%`} y1={`${y1}%`} x2="50%" y2="50%"
                      stroke={colors[gi]} strokeWidth="2.5" filter="url(#wireGlow)">
                      <animate attributeName="opacity" values="0.7;0.35;0.7;0.9;0.7" dur={`${3 + gi * 0.5}s`} repeatCount="indefinite"/>
                      <animate attributeName="stroke-dasharray" values="0,500;80,20;0,500" dur={`${5 + gi * 0.7}s`} repeatCount="indefinite"/>
                    </line>
                    <circle r="3.5" fill={colors[gi]}>
                      <animate attributeName="cx" values={`${x1}%;50%;${x1}%`} dur={`${2.5 + gi * 0.4}s`} repeatCount="indefinite"/>
                      <animate attributeName="cy" values={`${y1}%;50%;${y1}%`} dur={`${2.5 + gi * 0.4}s`} repeatCount="indefinite"/>
                      <animate attributeName="opacity" values="1;0.3;1" dur={`${2.5 + gi * 0.4}s`} repeatCount="indefinite"/>
                    </circle>
                    {tasteDNA.topGenres.slice(0, 5).map((_g2: string, gj: number) => {
                      if (gj <= gi) return null;
                      const a2 = (gj / n) * Math.PI * 2 - Math.PI / 2;
                      const x2 = 50 + Math.cos(a2) * 33;
                      const y2 = 50 + Math.sin(a2) * 33;
                      const mid = gi + gj;
                      return (
                        <g key={`nl-${gi}-${gj}`}>
                          <line x1={`${x1}%`} y1={`${y1}%`} x2={`${x2}%`} y2={`${y2}%`}
                            stroke={colors[gi]} strokeWidth="2">
                            <animate attributeName="opacity" values="0.5;0.85;0.5;0.3;0.5" dur={`${4 + mid * 0.3}s`} repeatCount="indefinite"/>
                            <animate attributeName="stroke-dasharray" values="0,300;50,15,50,185;0,300" dur={`${6 + mid * 0.4}s`} repeatCount="indefinite"/>
                          </line>
                          <line x1={`${x1}%`} y1={`${y1}%`} x2={`${x2}%`} y2={`${y2}%`}
                            stroke={colors[gj]} strokeWidth="1">
                            <animate attributeName="opacity" values="0.25;0.6;0.25" dur={`${3.5 + mid * 0.2}s`} repeatCount="indefinite"/>
                          </line>
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </svg>

            {/* Center node: YOU */}
            <div className="absolute constellation-center rounded-full flex flex-col items-center justify-center"
              style={{ left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: "64px", height: "64px", background: "radial-gradient(circle, rgba(168,85,247,0.25) 0%, rgba(168,85,247,0.05) 100%)", border: "2px solid rgba(168,85,247,0.5)", zIndex: 3, boxShadow: "0 0 40px rgba(168,85,247,0.15), inset 0 0 20px rgba(168,85,247,0.1)" }}>
              <span className="text-sm font-black" style={{ color: "#a855f7", textShadow: "0 0 12px rgba(168,85,247,0.5)" }}>YOU</span>
            </div>

          </div>
        </div>
      )}

      {/* Off The Radar */}
      {trySomethingNew.length > 0 && (
        <div className="w-full mt-10 pt-7" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
          <div className="flex items-center justify-between mb-4 px-2">
            <h3 className="text-lg font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>Off The Radar</h3>
            <div className="text-xs" style={{ color: "rgba(255,255,255,0.45)" }}>Sounds you haven't touched yet {"\u00b7"} 24 fresh picks</div>
          </div>
          <div ref={tryNewRailRef} className="flex gap-4 overflow-x-auto pb-4 pretty-horizontal-scroll" style={{ scrollbarWidth: "thin" }}>
            {trySomethingNew.slice(0, 10).map((t: any, i: number) => (
              <div key={`new-${t.id || i}`} className="shrink-0 w-[248px] rounded-xl p-3.5 transition-all hover:brightness-110 cursor-pointer"
                style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}
                onClick={() => onOpenTrackAnalysis({ id: t.id, title: t.title, artist: t.artist, artwork: t.artwork, preview_url: t.preview_url })}>
                <div className="relative group/tryplay">
                  {t.artwork && <img src={t.artwork} alt="" className="w-full h-[130px] rounded-lg object-cover mb-2" loading="lazy" />}
                  <button onClick={(e) => { e.stopPropagation(); onPlayTrack({ id: t.id, title: t.title, artist: t.artist, artwork: t.artwork, preview_url: t.preview_url }); }}
                    className="absolute bottom-4 right-2 w-10 h-10 rounded-full flex items-center justify-center opacity-0 group-hover/tryplay:opacity-100 translate-y-2 group-hover/tryplay:translate-y-0 transition-all duration-200 shadow-xl hover:scale-105"
                    style={{ background: "linear-gradient(135deg, #a855f7, #7c3aed)", boxShadow: "0 4px 15px rgba(168,85,247,0.4)" }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="white"><polygon points="8,5 19,12 8,19"/></svg>
                  </button>
                </div>
                <div className="text-sm font-bold truncate">{t.title}</div>
                <div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.55)" }}>{t.artist}</div>
                <div className="text-[11px] mt-1" style={{ color: "var(--accent)" }}>{t.genre_hint}</div>
                <div className="mt-2 flex gap-2">
                  <button onClick={(e) => { e.stopPropagation(); onPlayTrack({ id: t.id, title: t.title, artist: t.artist, artwork: t.artwork, preview_url: t.preview_url }); }}
                    className="px-2.5 py-1 rounded-md text-[11px] font-bold"
                    style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }}>Play</button>
                  <button onClick={(e) => { e.stopPropagation(); onOpenTrackAnalysis({ id: t.id, title: t.title, artist: t.artist, artwork: t.artwork, preview_url: t.preview_url }); }}
                    className="px-2.5 py-1 rounded-md text-[11px] font-bold"
                    style={{ background: "rgba(168,85,247,0.12)", color: "var(--accent)", border: "1px solid rgba(168,85,247,0.22)" }}>Analyze</button>
                  <button onClick={(e) => { e.stopPropagation(); onAddToQueue({ title: t.title, artist: t.artist, artwork: t.artwork, source: "user" }); }}
                    className="px-2.5 py-1 rounded-md text-[11px] font-bold"
                    style={{ background: "rgba(59,130,246,0.12)", color: "#60a5fa", border: "1px solid rgba(59,130,246,0.22)" }}>+ Queue</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cross-Platform Trending */}
      {crossTrending?.tracks?.length > 0 && (() => {
        const platforms = [
          { id: "all", label: "All", color: "#22c55e" },
          { id: "spotify", label: "Spotify", color: "#1ed760", icon: "\uD83D\uDFE2" },
          { id: "apple_music", label: "Apple Music", color: "#fc3c44", icon: "\uD83D\uDD34" },
          { id: "youtube", label: "YouTube", color: "#ff0000", icon: "\uD83D\uDD34" },
        ];
        const filtered = trendingPlatformFilter === "all"
          ? crossTrending.tracks
          : crossTrending.tracks.filter((t: any) => getTrackPlatforms(t).includes(trendingPlatformFilter as any));
        return (
        <div className="w-full mt-10 pt-7" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
          <div className="flex items-center justify-between mb-4 px-2">
            <h3 className="text-lg font-bold flex items-center gap-2" style={{ color: "rgba(255,255,255,0.7)" }}>
              <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping" style={{ background: "#22c55e" }}></span><span className="relative inline-flex rounded-full h-2.5 w-2.5" style={{ background: "#22c55e" }}></span></span>
              Blowing Up Right Now
            </h3>
            <div className="flex gap-1">
              {platforms.map((p) => (
                <button key={p.id} onClick={() => onSetTrendingPlatformFilter(p.id)}
                  className="text-[11px] font-bold px-2.5 py-1 rounded-full transition-all"
                  style={{
                    background: trendingPlatformFilter === p.id ? `${p.color}20` : "rgba(255,255,255,0.03)",
                    border: `1px solid ${trendingPlatformFilter === p.id ? `${p.color}50` : "rgba(255,255,255,0.08)"}`,
                    color: trendingPlatformFilter === p.id ? p.color : "rgba(255,255,255,0.4)",
                  }}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {filtered.slice(0, 10).map((t: any, i: number) => {
              const platformsForTrack = getTrackPlatforms(t);
              const trackPayload = { id: t.spotify_id, spotify_id: t.spotify_id, title: t.title, name: t.title, artist: t.artist, artwork: t.artwork, preview_url: t.preview_url, album: { name: t.album_name, id: t.album_id } };
              const liked = isLikedTrack(trackPayload);
              return (
              <div key={`ct-${i}`} className="flex items-center gap-3 p-3 rounded-xl group transition-all hover:bg-white/[0.04]"
                style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}>
                {/* Rank */}
                <span className="text-sm font-bold w-5 text-right shrink-0" style={{ color: i < 3 ? "#a855f7" : "rgba(255,255,255,0.3)" }}>{i + 1}</span>
                {/* Artwork + play overlay */}
                <div className="relative shrink-0 cursor-pointer" onClick={() => onPlayTrack(trackPayload)}>
                  {t.artwork ? <img src={t.artwork} alt="" className="w-12 h-12 rounded-lg" loading="lazy" /> : <div className="w-12 h-12 rounded-lg" style={{ background: "rgba(255,255,255,0.06)" }} />}
                  <div className="absolute inset-0 flex items-center justify-center rounded-lg opacity-0 group-hover:opacity-100 transition-all" style={{ background: "rgba(0,0,0,0.5)" }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="white"><polygon points="6,3 20,12 6,21"/></svg>
                  </div>
                </div>
                {/* Title + Artist */}
                <div className="flex-1 min-w-0 cursor-pointer" onClick={() => onOpenTrackAnalysis(trackPayload)}>
                  <p className="text-sm font-bold truncate">{t.title}</p>
                  <p className="text-[11px] truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{t.artist}</p>
                </div>
                {/* Platform badges */}
                <div className="flex items-center gap-1 shrink-0">
                  {platformsForTrack.includes("spotify") && <span className="w-4 h-4 rounded-full flex items-center justify-center" style={{ background: "rgba(30,215,96,0.15)" }}><svg width="10" height="10" viewBox="0 0 24 24" fill="#1ed760"><circle cx="12" cy="12" r="10"/></svg></span>}
                  {platformsForTrack.includes("apple_music") && <span className="w-4 h-4 rounded-full flex items-center justify-center" style={{ background: "rgba(252,60,68,0.15)" }}><svg width="10" height="10" viewBox="0 0 24 24" fill="#fc3c44"><circle cx="12" cy="12" r="10"/></svg></span>}
                  {platformsForTrack.includes("youtube") && <span className="w-4 h-4 rounded-full flex items-center justify-center" style={{ background: "rgba(255,0,0,0.15)" }}><svg width="10" height="10" viewBox="0 0 24 24" fill="#ff0000"><circle cx="12" cy="12" r="10"/></svg></span>}
                </div>
                {/* Heat score */}
                <div className="text-right shrink-0 w-10">
                  <span className="text-xs font-bold" style={{ color: platformsForTrack.length >= 3 ? "#22c55e" : platformsForTrack.length >= 2 ? "#f59e0b" : "rgba(255,255,255,0.5)" }}>{t.heat_score}</span>
                  <p className="text-[8px]" style={{ color: "rgba(255,255,255,0.25)" }}>{platformsForTrack.length || Number(t.platform_count || 0)}x</p>
                </div>
                {/* Heart */}
                <button onClick={(e) => { e.stopPropagation(); onToggleLikeTrack(trackPayload); }}
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:scale-110 active:scale-90 transition-all shrink-0"
                  style={{ color: liked ? "#f472b6" : "rgba(255,255,255,0.25)" }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill={liked ? "#f472b6" : "none"} stroke="currentColor" strokeWidth="2">
                    <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                  </svg>
                </button>
                {/* Queue button */}
                <button onClick={(e) => { e.stopPropagation(); onAddToQueue({ title: t.title, artist: t.artist, artwork: t.artwork, source: "user" }); }}
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 transition-all shrink-0"
                  style={{ color: "rgba(255,255,255,0.3)" }} title="Add to queue">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                </button>
              </div>
              );
            })}
          </div>
          {filtered.length === 0 && (
            <div className="text-sm text-center py-4" style={{ color: "rgba(255,255,255,0.3)" }}>No tracks trending on this platform right now</div>
          )}
        </div>
      );})()}

      {/* Trending Music Videos */}
      {youtubePreviews.length > 0 && (
        <div className="w-full mt-10 pt-7" style={{ borderTop: "1px solid rgba(255,255,255,0.10)" }}>
          <div className="flex items-center justify-between mb-4 px-2 gap-3">
            <div>
              <h3 className="text-xl font-bold" style={{ color: "rgba(255,255,255,0.82)" }}>Trending Music Videos</h3>
              <div className="text-sm" style={{ color: "rgba(255,255,255,0.5)" }}>Explore what's hot on YouTube right now</div>
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                onClick={() => youtubeRailRef.current?.scrollBy({ left: -300, behavior: "smooth" })}
                disabled={!youtubeCanScrollLeft}
                aria-label="Scroll trending videos left"
                className="w-8 h-8 rounded-full text-sm flex items-center justify-center transition-all"
                style={{
                  background: youtubeCanScrollLeft ? "rgba(168,85,247,0.18)" : "rgba(255,255,255,0.04)",
                  border: youtubeCanScrollLeft ? "1px solid rgba(168,85,247,0.55)" : "1px solid rgba(255,255,255,0.12)",
                  color: youtubeCanScrollLeft ? "#c084fc" : "rgba(255,255,255,0.35)",
                  cursor: youtubeCanScrollLeft ? "pointer" : "not-allowed",
                  opacity: youtubeCanScrollLeft ? 1 : 0.65,
                }}
              >
                {"\u2039"}
              </button>
              <button
                onClick={() => youtubeRailRef.current?.scrollBy({ left: 300, behavior: "smooth" })}
                disabled={!youtubeCanScrollRight}
                aria-label="Scroll trending videos right"
                className="w-8 h-8 rounded-full text-sm flex items-center justify-center transition-all"
                style={{
                  background: youtubeCanScrollRight ? "rgba(168,85,247,0.18)" : "rgba(255,255,255,0.04)",
                  border: youtubeCanScrollRight ? "1px solid rgba(168,85,247,0.55)" : "1px solid rgba(255,255,255,0.12)",
                  color: youtubeCanScrollRight ? "#c084fc" : "rgba(255,255,255,0.35)",
                  cursor: youtubeCanScrollRight ? "pointer" : "not-allowed",
                  opacity: youtubeCanScrollRight ? 1 : 0.65,
                }}
              >
                {"\u203A"}
              </button>
            </div>
          </div>

          <div ref={youtubeRailRef} className="flex gap-3 overflow-x-auto pb-2 pretty-horizontal-scroll" style={{ scrollbarWidth: "thin", scrollBehavior: "smooth" }}>
            {youtubePreviews.map((v:any, i:number) => (
              <div key={`yt-${v.video_id}-${i}`}
                className="shrink-0 w-[260px] rounded-xl p-3"
                style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.10)" }}
                onClick={() => onSetYoutubeNowPlaying(youtubeNowPlaying?.video_id === v.video_id ? null : v)}>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(255,0,0,0.15)", color: "#ff7b7b", border: "1px solid rgba(255,0,0,0.35)" }}>#{i+1} Trending</span>
                  {typeof v.views === "number" && <span className="text-[11px]" style={{ color: "rgba(255,255,255,0.55)" }}>{Math.round(v.views/1000)}K views</span>}
                </div>
                <div className="w-full rounded-lg overflow-hidden mb-2 relative" style={{ background: "rgba(0,0,0,0.25)", aspectRatio: "9/14" }}>
                  {youtubeNowPlaying?.video_id === v.video_id ? (
                    <iframe
                      src={v.embed_url || `https://www.youtube.com/embed/${v.video_id}?autoplay=1&mute=1&rel=0&playsinline=1`}
                      allow="autoplay; encrypted-media"
                      allowFullScreen
                      className="absolute inset-0 w-full h-full"
                      style={{ border: "none" }}
                    />
                  ) : v.thumbnail ? (
                    <img src={v.thumbnail} alt="" className="w-full h-full object-cover" loading="lazy" />
                  ) : (
                    <div className="w-full h-full" />
                  )}
                </div>
                <div className="text-sm font-bold line-clamp-2 mb-1">{v.title || v.seed_query}</div>
                <div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.6)" }}>{v.channel || "YouTube"}</div>
                <div className="mt-3 flex gap-2">
                  <button onClick={() => { onSetYoutubeNowPlaying(v); onPlayInMiniPlayer(v.video_id, v.title || "", v.channel || "", v.thumbnail || ""); }}
                    className="px-2.5 py-1 rounded-md text-xs font-bold"
                    style={{ background: "rgba(255,0,0,0.16)", border: "1px solid rgba(255,0,0,0.35)", color: "#ff6b6b" }}>Play Video</button>
                  <a href={v.url} target="_blank" rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-md text-xs font-bold"
                    style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.14)" }}>YouTube {"\u2197"}</a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
