"use client";

import { useEffect, useState, useRef } from "react";
import { api } from "@/lib/api";

export default function DiscoverPage() {
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [identifying, setIdentifying] = useState(false);
  const [identified, setIdentified] = useState<any>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const [recording, setRecording] = useState(false);
  const [voiceResult, setVoiceResult] = useState<any>(null);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [playlistDesc, setPlaylistDesc] = useState("");
  const [playlistDuration, setPlaylistDuration] = useState(30);
  const [playlistLoading, setPlaylistLoading] = useState(false);
  const [playlist, setPlaylist] = useState<any>(null);
  const [breakouts, setBreakouts] = useState<any>(null);
  const [breakoutLoading, setBreakoutLoading] = useState(false);
  const [moodRecs, setMoodRecs] = useState<any>(null);
  const [moodLoading, setMoodLoading] = useState(false);
  const [tasteGraph, setTasteGraph] = useState<any>(null);
  const [graphLoading, setGraphLoading] = useState(false);
  const [graphQuery, setGraphQuery] = useState("");
  const [graphQueryResult, setGraphQueryResult] = useState<any>(null);
  const [trending, setTrending] = useState<any>(null);
  const [trendingLoading, setTrendingLoading] = useState(false);
  const [lyricsTrack, setLyricsTrack] = useState("");
  const [lyricsArtist, setLyricsArtist] = useState("");
  const [lyricsResult, setLyricsResult] = useState<any>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [sampleTrack, setSampleTrack] = useState("");
  const [sampleArtist, setSampleArtist] = useState("");
  const [samplesResult, setSamplesResult] = useState<any>(null);
  const [samplesLoading, setSamplesLoading] = useState(false);

  useEffect(() => { loadTrending(); loadMoodRecs(); }, []);

  async function loadTrending() {
    setTrendingLoading(true);
    try { setTrending(await api.get("/trending/unified")); } catch {}
    setTrendingLoading(false);
  }
  async function loadMoodRecs() {
    setMoodLoading(true);
    try { setMoodRecs(await api.get("/recommendations/mood")); } catch {}
    setMoodLoading(false);
  }
  async function identifyAudio() {
    if (!audioFile) return;
    setIdentifying(true);
    try {
      const fd = new FormData(); fd.append("file", audioFile);
      const r = await fetch("/api/audio/identify", { method: "POST", headers: api.getToken() ? { Authorization: `Bearer ${api.getToken()}` } : {}, body: fd });
      setIdentified(await r.json());
    } catch {}
    setIdentifying(false);
  }
  async function startVoiceSearch() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream); chunksRef.current = [];
      rec.ondataavailable = (e) => chunksRef.current.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        setVoiceLoading(true);
        try {
          const fd = new FormData(); fd.append("file", new Blob(chunksRef.current, { type: "audio/webm" }), "voice.webm");
          const r = await fetch("/api/search/voice-v2", { method: "POST", headers: api.getToken() ? { Authorization: `Bearer ${api.getToken()}` } : {}, body: fd });
          setVoiceResult(await r.json());
        } catch {}
        setVoiceLoading(false);
      };
      rec.start(); mediaRecorderRef.current = rec; setRecording(true);
    } catch {}
  }
  function stopVoiceSearch() { mediaRecorderRef.current?.stop(); setRecording(false); }
  async function generatePlaylist() {
    if (!playlistDesc) return; setPlaylistLoading(true);
    try { setPlaylist(await api.post("/playlist/generate", { description: playlistDesc, duration_minutes: playlistDuration })); } catch {}
    setPlaylistLoading(false);
  }
  async function detectBreakouts() {
    setBreakoutLoading(true);
    try { setBreakouts(await api.get("/breakout/detect")); } catch {}
    setBreakoutLoading(false);
  }
  async function loadTasteGraph() {
    setGraphLoading(true);
    try { setTasteGraph(await api.get("/taste/graph")); } catch {}
    setGraphLoading(false);
  }
  async function queryTasteGraph() {
    if (!graphQuery) return;
    try { setGraphQueryResult(await api.get(`/taste/query?q=${encodeURIComponent(graphQuery)}`)); } catch {}
  }
  async function analyzeLyrics() {
    if (!lyricsTrack || !lyricsArtist) return; setLyricsLoading(true);
    try { setLyricsResult(await api.get(`/lyrics/analyze/${encodeURIComponent(lyricsTrack)}/${encodeURIComponent(lyricsArtist)}`)); } catch {}
    setLyricsLoading(false);
  }
  async function detectSamples() {
    if (!sampleTrack || !sampleArtist) return; setSamplesLoading(true);
    try { setSamplesResult(await api.get(`/samples/detect/${encodeURIComponent(sampleTrack)}/${encodeURIComponent(sampleArtist)}`)); } catch {}
    setSamplesLoading(false);
  }

  return (
    <div className="min-h-screen p-6" style={{ background: "linear-gradient(180deg, rgba(8,6,18,1) 0%, rgba(12,10,24,1) 100%)", color: "var(--fg)" }}>
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center gap-3 mb-8">
          <a href="/search" className="text-sm px-3 py-1.5 rounded-lg" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}>← Search</a>
          <h1 className="text-3xl font-black">Discover</h1>
          <span className="text-xs px-2 py-1 rounded-full font-bold" style={{ background: "rgba(168,85,247,0.15)", color: "#a855f7", border: "1px solid rgba(168,85,247,0.3)" }}>NEW</span>
        </div>

        {/* Top: Audio ID + Voice + Smart Playlist */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          {/* Audio ID */}
          <div className="rounded-2xl p-5" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(168,85,247,0.15)" }}>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: "rgba(168,85,247,0.2)" }}>🎤</div>
              <h2 className="text-lg font-bold">Audio ID</h2>
            </div>
            <p className="text-xs mb-3" style={{ color: "rgba(255,255,255,0.45)" }}>Upload audio to identify any song</p>
            <input ref={audioInputRef} type="file" accept="audio/*" className="hidden" onChange={(e) => setAudioFile(e.target.files?.[0] || null)} />
            <div className="flex gap-2">
              <button onClick={() => audioInputRef.current?.click()} className="flex-1 px-3 py-2.5 rounded-xl text-sm font-bold" style={{ background: "rgba(168,85,247,0.15)", border: "1px solid rgba(168,85,247,0.25)", color: "#a855f7" }}>{audioFile ? audioFile.name.slice(0, 15) + "..." : "Choose File"}</button>
              <button onClick={identifyAudio} disabled={!audioFile || identifying} className="px-4 py-2.5 rounded-xl text-sm font-bold" style={{ background: "rgba(168,85,247,0.25)", border: "1px solid rgba(168,85,247,0.3)", color: "#a855f7" }}>{identifying ? "..." : "ID"}</button>
            </div>
            {identified && <div className="mt-3 p-3 rounded-xl" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>{identified.identified ? <><p className="text-sm font-bold">{identified.title}</p><p className="text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>{identified.artist}</p></> : <p className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>{identified.message}</p>}</div>}
          </div>

          {/* Voice Search */}
          <div className="rounded-2xl p-5" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(34,197,94,0.15)" }}>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: "rgba(34,197,94,0.2)" }}>🔍</div>
              <h2 className="text-lg font-bold">Voice Search</h2>
            </div>
            <p className="text-xs mb-3" style={{ color: "rgba(255,255,255,0.45)" }}>Speak your search query</p>
            <button onClick={recording ? stopVoiceSearch : startVoiceSearch} className="w-full px-4 py-3 rounded-xl text-sm font-bold" style={{ background: recording ? "rgba(239,68,68,0.2)" : "rgba(34,197,94,0.15)", border: `1px solid ${recording ? "rgba(239,68,68,0.3)" : "rgba(34,197,94,0.25)"}`, color: recording ? "#ef4444" : "#22c55e" }}>{recording ? "⏹ Stop" : voiceLoading ? "Searching..." : "🎤 Record"}</button>
            {voiceResult && <div className="mt-3 p-3 rounded-xl" style={{ background: "rgba(255,255,255,0.03)" }}><p className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>Heard:</p><p className="text-sm font-bold">{voiceResult.transcription}</p></div>}
          </div>

          {/* Smart Playlist */}
          <div className="rounded-2xl p-5" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(59,130,246,0.15)" }}>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: "rgba(59,130,246,0.2)" }}>🎵</div>
              <h2 className="text-lg font-bold">AI Playlist</h2>
            </div>
            <input value={playlistDesc} onChange={(e) => setPlaylistDesc(e.target.value)} onKeyDown={(e) => e.key === "Enter" && generatePlaylist()} placeholder="Describe a vibe..." className="w-full px-3 py-2.5 rounded-xl text-sm mb-2" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "var(--fg)" }} />
            <div className="flex items-center gap-2 mb-2"><span className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>{playlistDuration}min</span><input type="range" min="10" max="120" value={playlistDuration} onChange={(e) => setPlaylistDuration(Number(e.target.value))} className="flex-1" style={{ accentColor: "#3b82f6" }} /></div>
            <button onClick={generatePlaylist} disabled={!playlistDesc || playlistLoading} className="w-full px-4 py-2.5 rounded-xl text-sm font-bold" style={{ background: "rgba(59,130,246,0.15)", border: "1px solid rgba(59,130,246,0.25)", color: "#3b82f6" }}>{playlistLoading ? "Generating..." : "Generate Playlist"}</button>
          </div>
        </div>

        {/* Playlist Results */}
        {playlist && <div className="mb-8 rounded-2xl p-5" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(59,130,246,0.15)" }}>
          <div className="flex items-center justify-between mb-4"><h3 className="text-lg font-bold">Generated Playlist</h3><span className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>{playlist.track_count} tracks · {playlist.actual_duration_minutes}min</span></div>
          {playlist.arc?.arc_description && <p className="text-sm mb-4" style={{ color: "rgba(255,255,255,0.5)" }}>{playlist.arc.arc_description}</p>}
          <div className="space-y-1">{playlist.tracks?.map((t: any, i: number) => (
            <div key={i} className="flex items-center gap-3 p-2.5 rounded-xl" style={{ background: "rgba(255,255,255,0.02)" }}>
              <span className="text-xs font-mono w-5 text-right" style={{ color: "rgba(255,255,255,0.3)" }}>{i+1}</span>
              {t.artwork && <img src={t.artwork} alt="" className="w-9 h-9 rounded-lg" />}
              <div className="flex-1 min-w-0"><p className="text-sm font-bold truncate">{t.title}</p><p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.45)" }}>{t.artist}</p></div>
              <span className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: "rgba(59,130,246,0.1)", color: "#3b82f6" }}>{t.segment}</span>
            </div>
          ))}</div>
        </div>}

        {/* Breakout + Taste Graph */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
          <div className="rounded-2xl p-5" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(245,158,11,0.15)" }}>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2"><div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: "rgba(245,158,11,0.2)" }}>⚡</div><h2 className="text-lg font-bold">Breakout Detector</h2></div>
              <button onClick={detectBreakouts} disabled={breakoutLoading} className="px-3 py-1.5 rounded-lg text-xs font-bold" style={{ background: "rgba(245,158,11,0.15)", color: "#f59e0b" }}>{breakoutLoading ? "Scanning..." : "Scan"}</button>
            </div>
            <p className="text-xs mb-3" style={{ color: "rgba(255,255,255,0.4)" }}>Artists about to blow up</p>
            {breakouts?.breakout_artists?.map((a: any, i: number) => (
              <div key={i} className="flex items-center gap-3 p-2.5 rounded-xl mb-1" style={{ background: "rgba(255,255,255,0.02)" }}>
                {a.image && <img src={a.image} alt="" className="w-10 h-10 rounded-full" />}
                <div className="flex-1 min-w-0"><p className="text-sm font-bold truncate">{a.name}</p><p className="text-[10px]" style={{ color: "rgba(255,255,255,0.4)" }}>{a.followers?.toLocaleString()} followers</p></div>
                <div className="text-right"><p className="text-lg font-black" style={{ color: a.breakout_probability > 70 ? "#22c55e" : "#f59e0b" }}>{a.breakout_probability}%</p></div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl p-5" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(168,85,247,0.15)" }}>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2"><div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: "rgba(168,85,247,0.2)" }}>🕸️</div><h2 className="text-lg font-bold">Taste Graph</h2></div>
              <button onClick={loadTasteGraph} disabled={graphLoading} className="px-3 py-1.5 rounded-lg text-xs font-bold" style={{ background: "rgba(168,85,247,0.15)", color: "#a855f7" }}>{graphLoading ? "..." : "Build"}</button>
            </div>
            <div className="flex gap-2 mb-3">
              <input value={graphQuery} onChange={(e) => setGraphQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && queryTasteGraph()} placeholder="Ask: artists fans of X and Y love..." className="flex-1 px-3 py-2 rounded-xl text-xs" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "var(--fg)" }} />
              <button onClick={queryTasteGraph} className="px-3 py-2 rounded-xl text-xs font-bold" style={{ background: "rgba(168,85,247,0.15)", color: "#a855f7" }}>Ask</button>
            </div>
            {tasteGraph && <p className="text-xs mb-2" style={{ color: "rgba(255,255,255,0.4)" }}>{tasteGraph.node_count} nodes · {tasteGraph.edge_count} edges</p>}
            {graphQueryResult && <div className="p-3 rounded-xl" style={{ background: "rgba(255,255,255,0.03)" }}>
              <p className="text-xs mb-2" style={{ color: "rgba(255,255,255,0.5)" }}>{graphQueryResult.reasoning}</p>
              <div className="flex flex-wrap gap-1 mb-2">{graphQueryResult.matching_artists?.map((a: string) => <span key={a} className="text-[10px] px-2 py-0.5 rounded-full font-bold" style={{ background: "rgba(168,85,247,0.1)", color: "#a855f7" }}>{a}</span>)}</div>
              {graphQueryResult.suggested_new?.length > 0 && <><p className="text-[10px] mb-1" style={{ color: "rgba(255,255,255,0.3)" }}>Try:</p><div className="flex flex-wrap gap-1">{graphQueryResult.suggested_new.map((a: string) => <span key={a} className="text-[10px] px-2 py-0.5 rounded-full font-bold" style={{ background: "rgba(34,197,94,0.1)", color: "#22c55e" }}>{a}</span>)}</div></>}
            </div>}
          </div>
        </div>

        {/* Lyrics + Samples */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
          <div className="rounded-2xl p-5" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(34,197,94,0.15)" }}>
            <h2 className="text-lg font-bold mb-3">📝 Lyrics Analysis</h2>
            <div className="flex gap-2 mb-2">
              <input value={lyricsTrack} onChange={(e) => setLyricsTrack(e.target.value)} placeholder="Track" className="flex-1 px-3 py-2 rounded-xl text-xs" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "var(--fg)" }} />
              <input value={lyricsArtist} onChange={(e) => setLyricsArtist(e.target.value)} placeholder="Artist" className="flex-1 px-3 py-2 rounded-xl text-xs" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "var(--fg)" }} />
            </div>
            <button onClick={analyzeLyrics} disabled={lyricsLoading || !lyricsTrack || !lyricsArtist} className="w-full px-3 py-2 rounded-xl text-xs font-bold mb-3" style={{ background: "rgba(34,197,94,0.15)", color: "#22c55e" }}>{lyricsLoading ? "Analyzing..." : "Analyze"}</button>
            {lyricsResult?.analysis && <div className="space-y-2 max-h-[300px] overflow-y-auto" style={{ scrollbarWidth: "thin" }}>
              <p className="text-sm" style={{ color: "rgba(255,255,255,0.7)" }}>{lyricsResult.analysis.summary}</p>
              <div className="flex flex-wrap gap-1">{lyricsResult.analysis.themes?.map((t: string) => <span key={t} className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: "rgba(34,197,94,0.1)", color: "#22c55e" }}>{t}</span>)}</div>
              <div className="flex gap-3"><span className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>Sentiment: <b style={{ color: (lyricsResult.analysis.sentiment?.score||0) > 0 ? "#22c55e" : "#ef4444" }}>{lyricsResult.analysis.sentiment?.overall}</b></span><span className="text-xs font-bold" style={{ color: "#a855f7" }}>Score: {lyricsResult.analysis.overall_score}/100</span></div>
              {lyricsResult.analysis.rhyme_analysis?.notable_bars?.map((b: string, i: number) => <p key={i} className="text-xs italic px-3 py-1.5 rounded-lg" style={{ background: "rgba(255,255,255,0.03)", borderLeft: "2px solid rgba(34,197,94,0.3)", color: "rgba(255,255,255,0.6)" }}>"{b}"</p>)}
            </div>}
          </div>

          <div className="rounded-2xl p-5" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(239,68,68,0.15)" }}>
            <h2 className="text-lg font-bold mb-3">🔗 Sample Detection</h2>
            <div className="flex gap-2 mb-2">
              <input value={sampleTrack} onChange={(e) => setSampleTrack(e.target.value)} placeholder="Track" className="flex-1 px-3 py-2 rounded-xl text-xs" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "var(--fg)" }} />
              <input value={sampleArtist} onChange={(e) => setSampleArtist(e.target.value)} placeholder="Artist" className="flex-1 px-3 py-2 rounded-xl text-xs" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "var(--fg)" }} />
            </div>
            <button onClick={detectSamples} disabled={samplesLoading || !sampleTrack || !sampleArtist} className="w-full px-3 py-2 rounded-xl text-xs font-bold mb-3" style={{ background: "rgba(239,68,68,0.15)", color: "#ef4444" }}>{samplesLoading ? "Detecting..." : "Find Samples"}</button>
            {samplesResult && <div className="space-y-2 max-h-[300px] overflow-y-auto" style={{ scrollbarWidth: "thin" }}>
              <p className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>{samplesResult.total_connections} connections</p>
              {samplesResult.summary?.samples_used?.length > 0 && <div><p className="text-xs font-bold mb-1" style={{ color: "#f59e0b" }}>Samples Used</p>{samplesResult.summary.samples_used.map((s: any, i: number) => <p key={i} className="text-xs ml-2" style={{ color: "rgba(255,255,255,0.6)" }}>• {s.title} — {s.artist}</p>)}</div>}
              {samplesResult.summary?.sampled_by?.length > 0 && <div><p className="text-xs font-bold mb-1" style={{ color: "#22c55e" }}>Sampled By</p>{samplesResult.summary.sampled_by.map((s: any, i: number) => <p key={i} className="text-xs ml-2" style={{ color: "rgba(255,255,255,0.6)" }}>• {s.title} — {s.artist}</p>)}</div>}
            </div>}
          </div>
        </div>

        {/* Cross-Platform Trending */}
        <div className="rounded-2xl p-5 mb-8" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <div className="flex items-center gap-2 mb-4">
            <span className="relative flex h-3 w-3"><span className="absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping" style={{ background: "#22c55e" }}></span><span className="relative inline-flex rounded-full h-3 w-3" style={{ background: "#22c55e" }}></span></span>
            <h2 className="text-xl font-bold">Cross-Platform Trending</h2>
            {trending?.sources && <span className="text-xs ml-auto" style={{ color: "rgba(255,255,255,0.3)" }}>Spotify + Apple Music + YouTube</span>}
          </div>
          {trendingLoading ? <p className="text-sm" style={{ color: "rgba(255,255,255,0.3)" }}>Loading...</p> : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {trending?.tracks?.slice(0, 15).map((t: any, i: number) => (
                <div key={i} className="flex items-center gap-3 p-3 rounded-xl" style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.05)" }}>
                  {t.artwork && <img src={t.artwork} alt="" className="w-11 h-11 rounded-lg" />}
                  <div className="flex-1 min-w-0"><p className="text-sm font-bold truncate">{t.title}</p><p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.45)" }}>{t.artist}</p></div>
                  <div className="text-right shrink-0"><p className="text-sm font-bold" style={{ color: t.platform_count >= 3 ? "#22c55e" : t.platform_count >= 2 ? "#f59e0b" : "rgba(255,255,255,0.5)" }}>{t.heat_score}</p><p className="text-[9px]" style={{ color: "rgba(255,255,255,0.3)" }}>{t.platform_count} platforms</p></div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Mood Recs */}
        {moodRecs?.mood && <div className="rounded-2xl p-5 mb-8" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(59,130,246,0.15)" }}>
          <div className="flex items-center justify-between mb-4"><h2 className="text-xl font-bold">Mood: {moodRecs.mood.context}</h2><span className="text-xs px-3 py-1 rounded-full" style={{ background: "rgba(59,130,246,0.1)", color: "#3b82f6" }}>{moodRecs.mood.activity}</span></div>
          <p className="text-sm mb-4" style={{ color: "rgba(255,255,255,0.5)" }}>{moodRecs.mood.description}</p>
          {moodRecs.tracks?.length > 0 ? <div className="flex gap-3 overflow-x-auto pb-2 pretty-horizontal-scroll" style={{ scrollbarWidth: "thin" }}>
            {moodRecs.tracks.map((t: any, i: number) => <div key={i} className="shrink-0 w-[180px] rounded-xl p-3" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
              {t.artwork && <img src={t.artwork} alt="" className="w-full aspect-square rounded-lg mb-2" />}
              <p className="text-xs font-bold truncate">{t.title}</p><p className="text-[10px] truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{t.artist}</p>
            </div>)}
          </div> : <p className="text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>{moodRecs.message || "Connect Spotify"}</p>}
        </div>}
      </div>
    </div>
  );
}
