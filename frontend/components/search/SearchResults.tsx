"use client";

/**
 * SearchResults — main results display for the search page.
 * Renders the Spotify track results list in a standardized layout.
 * The full SearchResultsList component handles the detailed rendering;
 * this component wraps the common track-list display pattern used
 * across search modes (auto, tracks, discover).
 */

interface TrackCardProps {
  track: any;
  index: number;
  onPlay: (track: any) => void;
  onAnalyze: (track: any) => void;
}

function TrackCard({ track, index, onPlay, onAnalyze }: TrackCardProps) {
  const title = track?.name || track?.title || "";
  const artist = track?.artists?.map((a: any) => a.name).join(", ") || track?.artist || "";
  const artwork = track?.album?.images?.[0]?.url || track?.artwork;

  return (
    <div
      className="flex items-center gap-3 p-3 rounded-lg transition-all cursor-pointer group"
      style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)" }}
    >
      <span className="text-sm font-mono w-6 text-right font-bold" style={{ color: "rgba(255,255,255,0.3)" }}>
        {index + 1}
      </span>
      {artwork && (
        <div className="relative w-10 h-10 shrink-0">
          <img src={artwork} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" />
          <button
            onClick={(e) => { e.stopPropagation(); onPlay(track); }}
            className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity rounded-lg"
            style={{ background: "rgba(0,0,0,0.5)" }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="white"><polygon points="5 3 19 12 5 21 5 3" /></svg>
          </button>
        </div>
      )}
      <div className="flex-1 min-w-0" onClick={() => onAnalyze(track)}>
        <p className="text-sm font-bold truncate">{title}</p>
        <p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{artist}</p>
      </div>
      {track?.popularity != null && (
        <span
          className="text-[10px] font-bold px-2 py-0.5 rounded-full"
          style={{
            background: track.popularity > 70 ? "rgba(34,197,94,0.1)" : "rgba(249,115,22,0.1)",
            color: track.popularity > 70 ? "#22c55e" : "#f97316",
          }}
        >
          {track.popularity}
        </span>
      )}
    </div>
  );
}

interface SearchResultsProps {
  tracks: any[];
  onPlay: (track: any) => void;
  onAnalyze: (track: any) => void;
  maxItems?: number;
  emptyMessage?: string;
}

export default function SearchResults({ tracks, onPlay, onAnalyze, maxItems = 25, emptyMessage }: SearchResultsProps) {
  if (!tracks?.length) {
    if (emptyMessage) {
      return (
        <div className="py-8 text-center">
          <p className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>{emptyMessage}</p>
        </div>
      );
    }
    return null;
  }

  return (
    <div className="space-y-1.5">
      {tracks.slice(0, maxItems).map((track: any, i: number) => (
        <TrackCard
          key={track?.id || `track-${i}`}
          track={track}
          index={i}
          onPlay={onPlay}
          onAnalyze={onAnalyze}
        />
      ))}
    </div>
  );
}
