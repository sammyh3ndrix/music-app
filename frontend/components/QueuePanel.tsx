"use client";

import React, { memo, useCallback, useMemo, useState } from "react";
import type { QueueItem } from "./MiniPlayer";
import { playInMiniPlayer, removeFromQueue, moveInQueue, clearQueue, _queue, _saveQueue, toggleAutoStationModule, _fetchAndQueueSimilar, _searchAndPlay, loadState, getAutoFlowSettings, updateAutoFlowSettings, getAutoFlowStatus, type AutoFlowSettings } from "./MiniPlayer";

interface QueuePanelProps {
  queue: QueueItem[];
  state: { title: string; artist: string; artwork?: string };
  playing: boolean;
  autoStationEnabled: boolean;
  onClose: () => void;
  onQueueChange: () => void;
  onAutoStationChange: (enabled: boolean) => void;
  onPlayTrack: (item: QueueItem) => void;
}

const QueueItemRow = memo(({ item, index, onPlay, onRemove, onDrop, style }: {
  item: QueueItem; index: number;
  onPlay: (item: QueueItem) => void;
  onRemove: (i: number) => void;
  onDrop: (from: number, to: number) => void;
  style?: React.CSSProperties;
}) => (
  <div style={style}
    draggable
    onDragStart={(e) => { e.dataTransfer.setData("text/plain", String(index)); e.dataTransfer.effectAllowed = "move"; (e.target as HTMLElement).style.opacity = "0.4"; }}
    onDragEnd={(e) => { (e.target as HTMLElement).style.opacity = "1"; }}
    onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; (e.currentTarget as HTMLElement).style.borderTop = "2px solid #a855f7"; }}
    onDragLeave={(e) => { (e.currentTarget as HTMLElement).style.borderTop = "none"; }}
    onDrop={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).style.borderTop = "none"; const from = parseInt(e.dataTransfer.getData("text/plain")); if (!isNaN(from) && from !== index) onDrop(from, index); }}
    className="flex items-center gap-3 px-2 py-2 rounded-lg group cursor-grab active:cursor-grabbing transition-all hover:bg-white/[0.04]"
    onClick={() => onPlay(item)}>
    <div className="flex items-center gap-1 shrink-0">
      <svg className="opacity-0 group-hover:opacity-100 transition-all cursor-grab" width="10" height="10" viewBox="0 0 10 16" fill="rgba(255,255,255,0.25)"><circle cx="3" cy="2" r="1.2"/><circle cx="7" cy="2" r="1.2"/><circle cx="3" cy="6" r="1.2"/><circle cx="7" cy="6" r="1.2"/><circle cx="3" cy="10" r="1.2"/><circle cx="7" cy="10" r="1.2"/></svg>
      <span className="text-xs font-mono w-5 text-right" style={{ color: "rgba(255,255,255,0.25)" }}>{index + 1}</span>
    </div>
    {item.artwork ? <img src={item.artwork} alt="" className="w-10 h-10 rounded-lg shrink-0" /> :
      <div className="w-10 h-10 rounded-lg shrink-0 flex items-center justify-center" style={{ background: "rgba(255,255,255,0.04)" }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="rgba(255,255,255,0.2)"><polygon points="7,3 21,12 7,21"/></svg>
      </div>}
    <div className="flex-1 min-w-0">
      <p className="text-[13px] font-semibold truncate">{item.title}</p>
      <p className="text-[11px] truncate" style={{ color: "rgba(255,255,255,0.35)" }}>{item.artist}</p>
    </div>
    {item.source && (
      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0" style={{
        background: item.source === "album" ? "rgba(59,130,246,0.1)" : item.source === "similar" ? "rgba(34,197,94,0.1)" : item.source === "auto" ? "rgba(168,85,247,0.12)" : "rgba(168,85,247,0.1)",
        color: item.source === "album" ? "#60a5fa" : item.source === "similar" ? "#22c55e" : item.source === "auto" ? "#c084fc" : "#a855f7",
      }}>{item.source === "album" ? "Album" : item.source === "similar" ? "Similar" : item.source === "auto" ? "Auto" : "Added"}</span>
    )}
    <button onClick={(e) => { e.stopPropagation(); onRemove(index); }}
      className="w-6 h-6 rounded flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-white/10 transition-all shrink-0">
      <svg width="10" height="10" viewBox="0 0 10 10" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5"><line x1="1" y1="1" x2="9" y2="9"/><line x1="9" y1="1" x2="1" y2="9"/></svg>
    </button>
  </div>
));
QueueItemRow.displayName = "QueueItemRow";

const QueuePanel = memo(({ queue, state, playing, autoStationEnabled, onClose, onQueueChange, onAutoStationChange, onPlayTrack }: QueuePanelProps) => {
  const filteredQueue = queue.filter(q => !q.title.startsWith("__FETCH"));
  const [settings, setSettings] = useState<AutoFlowSettings>(() => getAutoFlowSettings());
  const status = useMemo(() => getAutoFlowStatus(), [queue.length, autoStationEnabled, settings]);

  const handleClear = useCallback(() => { clearQueue(); onQueueChange(); }, [onQueueChange]);
  const handleRemove = useCallback((i: number) => { removeFromQueue(i); onQueueChange(); }, [onQueueChange]);
  const handleDrop = useCallback((from: number, to: number) => { moveInQueue(from, to); onQueueChange(); }, [onQueueChange]);
  const handleToggleAuto = useCallback(() => {
    const newVal = toggleAutoStationModule();
    onAutoStationChange(newVal);
    if (newVal) {
      const now = loadState();
      if (now?.title && now?.artist) {
        void _fetchAndQueueSimilar(now.title, now.artist, "auto");
      }
    }
  }, [onAutoStationChange]);

  const updateSetting = useCallback(<K extends keyof AutoFlowSettings>(key: K, value: AutoFlowSettings[K]) => {
    const next = updateAutoFlowSettings({ [key]: value } as Partial<AutoFlowSettings>);
    setSettings(next);
    onQueueChange();
  }, [onQueueChange]);

  return (
    <div className="fixed right-0 top-0 bottom-[100px] z-[9998] w-[360px] flex flex-col"
      style={{ background: "rgba(12,10,22,0.98)", borderLeft: "1px solid rgba(168,85,247,0.1)", backdropFilter: "blur(20px)", boxShadow: "-4px 0 30px rgba(0,0,0,0.5)" }}>
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        <h3 className="text-2xl font-bold">Queue</h3>
        <div className="flex items-center gap-2">
          {queue.length > 0 && (
            <button onClick={handleClear}
              className="text-xs font-bold px-3 py-1.5 rounded-lg transition-all hover:bg-white/5"
              style={{ color: "rgba(255,255,255,0.4)" }}>Clear</button>
          )}
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5">
            <svg width="14" height="14" viewBox="0 0 10 10" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5"><line x1="1" y1="1" x2="9" y2="9"/><line x1="9" y1="1" x2="1" y2="9"/></svg>
          </button>
        </div>
      </div>

      {/* Now Playing */}
      <div className="px-5 py-3" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        <p className="text-[14px] font-bold tracking-widest mb-2" style={{ color: "rgba(168,85,247,0.75)" }}>NOW PLAYING</p>
        <div className="flex items-center gap-3">
          {state.artwork ? <img src={state.artwork} alt="" className="w-12 h-12 rounded-lg" /> :
            <div className="w-12 h-12 rounded-lg flex items-center justify-center" style={{ background: "rgba(168,85,247,0.1)" }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="#a855f7"><polygon points="7,3 21,12 7,21"/></svg>
            </div>}
          <div className="flex-1 min-w-0">
            <p className="text-[18px] font-bold truncate">{state.title}</p>
            <p className="text-[15px] truncate" style={{ color: "rgba(255,255,255,0.6)" }}>{state.artist}</p>
          </div>
          {playing && (
            <div className="flex items-end gap-[2px] h-4">
              {[0,1,2].map(i => (
                <div key={i} className="w-[2px] rounded-full" style={{ background: "#a855f7", height: `${40+i*20}%`, animation: `mpPulse ${0.4+i*0.15}s ease-in-out infinite` }} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Queue list - virtualized */}
      <div className="flex-1 overflow-y-auto px-3 py-2" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(168,85,247,0.3) transparent" }}>
        {filteredQueue.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-6">
            <div className="w-16 h-16 rounded-full flex items-center justify-center mb-4" style={{ background: "rgba(168,85,247,0.08)" }}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="rgba(168,85,247,0.4)" strokeWidth="1.5"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
            </div>
            <p className="text-[18px] font-bold mb-1" style={{ color: "rgba(255,255,255,0.78)" }}>Your queue is empty</p>
            <p className="text-[14px] leading-relaxed" style={{ color: "rgba(255,255,255,0.5)" }}>Play a song and we&apos;ll queue up similar tracks, or add songs manually</p>
          </div>
        ) : (
          <>
            <p className="text-[10px] font-bold tracking-widest px-2 mb-2 mt-1" style={{ color: "rgba(255,255,255,0.3)" }}>NEXT UP &middot; {queue.length} {queue.length === 1 ? "track" : "tracks"}</p>
            {filteredQueue.map((item, index) => (
              <QueueItemRow
                key={`${item.title}-${index}`}
                item={item}
                index={index}
                onPlay={onPlayTrack}
                onRemove={handleRemove}
                onDrop={handleDrop}
              />
            ))}
          </>
        )}
      </div>

      {/* Auto station toggle */}
      <div className="px-4 py-3" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[18px] font-semibold">Auto-flow station</div>
            <div className="text-[14px] leading-relaxed" style={{ color: "rgba(255,255,255,0.62)" }}>
              Keeps vibe-matched songs lined up after your own queue.
            </div>
          </div>
          <button
            onClick={handleToggleAuto}
            className="w-12 h-7 rounded-full relative transition-all"
            style={{ background: autoStationEnabled ? "#7c3aed" : "rgba(255,255,255,0.15)" }}
            title="Toggle auto-flow station"
          >
            <span className="absolute top-1 w-5 h-5 rounded-full bg-white transition-all" style={{ left: autoStationEnabled ? 26 : 2 }} />
          </button>
        </div>
      </div>

      {/* Auto-flow controls */}
      {autoStationEnabled && (
        <div className="px-4 pb-3 space-y-2" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
          <div className="text-[11px] font-bold tracking-widest pt-2" style={{ color: "rgba(255,255,255,0.35)" }}>AUTO-FLOW STATUS</div>
          <div className="text-[12px]" style={{ color: status.state === "error" ? "#f87171" : "rgba(255,255,255,0.7)" }}>
            {status.state === "idle" && "Idle"}
            {status.state === "refilling" && "Refilling..."}
            {status.state === "added" && `Added ${status.added} tracks`}
            {status.state === "nomatches" && "No matches found"}
            {status.state === "error" && `Error: ${status.lastError || "refill failed"}`}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px]" style={{ color: "rgba(255,255,255,0.55)" }}>Discovery
              <select className="w-full mt-1 text-[12px] rounded px-2 py-1 bg-black/30" value={settings.discoveryLevel}
                onChange={(e) => updateSetting("discoveryLevel", e.target.value as any)}>
                <option value="chill">Chill</option>
                <option value="balanced">Balanced</option>
                <option value="discovery">Discovery</option>
              </select>
            </label>
            <label className="text-[11px]" style={{ color: "rgba(255,255,255,0.55)" }}>Refill size
              <select className="w-full mt-1 text-[12px] rounded px-2 py-1 bg-black/30" value={settings.refillSize}
                onChange={(e) => updateSetting("refillSize", e.target.value as any)}>
                <option value="small">Small</option>
                <option value="medium">Medium</option>
                <option value="large">Large</option>
              </select>
            </label>
            <label className="text-[11px]" style={{ color: "rgba(255,255,255,0.55)" }}>Seed mode
              <select className="w-full mt-1 text-[12px] rounded px-2 py-1 bg-black/30" value={settings.seedMode}
                onChange={(e) => updateSetting("seedMode", e.target.value as any)}>
                <option value="current">Current only</option>
                <option value="blend">Blend recent</option>
              </select>
            </label>
            <label className="text-[11px]" style={{ color: "rgba(255,255,255,0.55)" }}>Explicit
              <select className="w-full mt-1 text-[12px] rounded px-2 py-1 bg-black/30" value={settings.explicitFilter}
                onChange={(e) => updateSetting("explicitFilter", e.target.value as any)}>
                <option value="allow">Allow all</option>
                <option value="cleanOnly">Clean only</option>
                <option value="explicitOnly">Explicit only</option>
              </select>
            </label>
          </div>

          <label className="flex items-center gap-2 text-[12px]" style={{ color: "rgba(255,255,255,0.6)" }}>
            <input type="checkbox" checked={settings.skipRemixLive} onChange={(e) => updateSetting("skipRemixLive", e.target.checked)} />
            Skip remix/live/acoustic edits
          </label>
        </div>
      )}
    </div>
  );
});
QueuePanel.displayName = "QueuePanel";

export default QueuePanel;
