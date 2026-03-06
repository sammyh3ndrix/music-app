"use client";

const MODES = [
  { id: "auto", label: "Auto" },
  { id: "ask", label: "Ask" },
  { id: "tracks", label: "Tracks" },
  { id: "artists", label: "Artists" },
  { id: "discover", label: "Discover" },
  { id: "profiles", label: "Profiles" },
  { id: "playlists", label: "Playlists" },
] as const;

export type SearchMode = (typeof MODES)[number]["id"];

interface ModeRouterProps {
  currentMode: string;
  hidden?: boolean;
  onModeChange: (mode: SearchMode) => void;
}

export default function ModeRouter({ currentMode, hidden, onModeChange }: ModeRouterProps) {
  if (hidden) return null;

  return (
    <div className="mb-4 flex flex-wrap gap-1.5">
      {MODES.map((m) => (
        <button
          key={`mode-${m.id}`}
          type="button"
          onClick={() => onModeChange(m.id)}
          className="px-3.5 py-1.5 rounded-full text-sm font-bold transition-all"
          style={{
            background: currentMode === m.id ? "rgba(168,85,247,0.2)" : "rgba(255,255,255,0.03)",
            border: currentMode === m.id ? "1px solid rgba(168,85,247,0.4)" : "1px solid rgba(255,255,255,0.08)",
            color: currentMode === m.id ? "white" : "rgba(255,255,255,0.6)",
          }}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}
