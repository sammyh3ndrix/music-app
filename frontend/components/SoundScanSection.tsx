"use client";
import type { MutableRefObject } from "react";
import type { ScanStage } from "@/lib/searchReducer";

interface SoundScanSectionProps {
  isRecording: boolean;
  scanCountdown: number;
  scanStage: ScanStage;
  audioLevel: number;
  recordingStatus: string;
  scanModalOpen: boolean;
  scanCancelledRef: MutableRefObject<boolean>;
  mediaRecorderRef: MutableRefObject<any>;
  onSetRecordingStatus: (v: string) => void;
  onSetScanCountdown: (v: number) => void;
  onSetScanModalOpen: (v: boolean) => void;
  onSetIsRecording: (v: boolean) => void;
  onSetScanStage: (v: ScanStage) => void;
}

export default function SoundScanSection({
  isRecording, scanCountdown, scanStage, audioLevel, recordingStatus, scanModalOpen,
  scanCancelledRef, mediaRecorderRef,
  onSetRecordingStatus, onSetScanCountdown, onSetScanModalOpen, onSetIsRecording, onSetScanStage,
}: SoundScanSectionProps) {
  const cancelScan = () => {
    scanCancelledRef.current = true;
    try {
      const mr: any = mediaRecorderRef.current as any;
      if (mr && mr.state === "recording") mr.stop();
    } catch {}
    onSetRecordingStatus("");
    onSetScanCountdown(0);
    onSetScanModalOpen(false);
    onSetIsRecording(false);
    onSetScanStage("idle");
  };

  return (
    <>
      {/* SoundScan button */}
      <div className="mt-3 px-1">
        <button type="button" disabled
          className={"suggestion-pill w-full flex items-center justify-center gap-3 px-6 py-4 rounded-2xl text-lg font-bold transition-all opacity-50 cursor-not-allowed"}
          style={{
            background: isRecording ? "linear-gradient(135deg, rgba(239,68,68,0.12), rgba(168,85,247,0.08))" : "rgba(255,255,255,0.02)",
            color: isRecording ? "#ef4444" : "rgba(168,85,247,0.9)",
          }}>
          {isRecording ? (
            <>
              <div className="flex items-center gap-1">
                {[0,1,2,3,4,5,6].map(i => (
                  <div key={i} className="w-1 rounded-full animate-pulse" style={{ height: `${10 + Math.random() * 18}px`, background: "rgba(239,68,68,0.7)", animationDelay: `${i * 0.12}s` }} />
                ))}
              </div>
              <span>Scanning...</span>
              <span className="text-sm font-mono" style={{ color: "rgba(239,68,68,0.7)" }}>{scanCountdown}s</span>
            </>
          ) : (
            <>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="12" cy="12" r="3"/>
                <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>
              </svg>
              <span>SoundScan</span><span className="text-xs px-2 py-0.5 rounded-full ml-1" style={{ background: "rgba(250,204,21,0.15)", color: "#facc15", border: "1px solid rgba(250,204,21,0.3)" }}>Coming Soon</span>
              <span className="text-sm" style={{ color: "rgba(255,255,255,0.3)" }}>Identify any song playing nearby</span>
            </>
          )}
        </button>
        {recordingStatus && !isRecording && (
          <div className="text-center mt-3 py-2 px-4 rounded-xl text-sm font-bold animate-fade-up" style={{
            background: recordingStatus.includes("Could not") || recordingStatus.includes("denied") || recordingStatus.includes("failed") ? "rgba(239,68,68,0.08)" : "rgba(34,197,94,0.08)",
            border: recordingStatus.includes("Could not") || recordingStatus.includes("denied") || recordingStatus.includes("failed") ? "1px solid rgba(239,68,68,0.15)" : "1px solid rgba(34,197,94,0.15)",
            color: recordingStatus.includes("Could not") || recordingStatus.includes("denied") || recordingStatus.includes("failed") ? "rgba(239,68,68,0.8)" : "rgba(34,197,94,0.8)"
          }}>
            {recordingStatus.includes("Could not") || recordingStatus.includes("denied") || recordingStatus.includes("failed") ? recordingStatus : "Found: " + recordingStatus}
          </div>
        )}
      </div>

      {/* SoundScan modal */}
      {scanModalOpen && (
        <div className="fixed inset-0 z-[999]" onClick={cancelScan} style={{ position: "fixed", inset: 0, width: "100vw", height: "100vh", background: "radial-gradient(ellipse at 50% 35%, rgba(30,40,80,0.5), rgba(4,4,12,0.98) 70%)", backdropFilter: "blur(12px)" }}>
          {/* scattered stars */}
          <div className="absolute inset-0" style={{ backgroundImage: "radial-gradient(1.5px 1.5px at 15% 25%, rgba(255,255,255,.7), transparent), radial-gradient(1px 1px at 55% 12%, rgba(255,255,255,.5), transparent), radial-gradient(2px 2px at 82% 65%, rgba(255,255,255,.6), transparent), radial-gradient(1px 1px at 40% 78%, rgba(255,255,255,.4), transparent), radial-gradient(1.5px 1.5px at 70% 45%, rgba(255,255,255,.55), transparent), radial-gradient(1px 1px at 25% 60%, rgba(255,255,255,.45), transparent), radial-gradient(2px 2px at 90% 20%, rgba(255,255,255,.5), transparent), radial-gradient(1px 1px at 8% 85%, rgba(255,255,255,.35), transparent)" }} />

          {/* centered lyre + close button container */}
          <div className="absolute inset-0 flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
            <div className="relative" style={{ width: "min(420px, 60vw)", height: "min(520px, 70vh)" }}>
              {/* lyre SVG */}
              <svg viewBox="0 0 500 700" className="w-full h-full" style={{ filter: "drop-shadow(0 0 24px rgba(180,220,255,0.45))" }}>
                <defs>
                  <linearGradient id="lyreGlow" x1="0" y1="0" x2="0.5" y2="1">
                    <stop offset="0%" stopColor="rgba(220,240,255,0.95)"/>
                    <stop offset="100%" stopColor="rgba(140,190,255,0.8)"/>
                  </linearGradient>
                </defs>
                <path d="M140 125 C80 165,65 290,105 400 C130 475,175 530,250 555 C325 530,370 475,395 400 C435 290,420 165,360 125" fill="none" stroke="url(#lyreGlow)" strokeWidth="5" strokeLinecap="round"/>
                <path d="M130 125 C105 108,112 80,140 80 C162 80,170 100,158 118 C148 132,130 138,115 128" fill="none" stroke="url(#lyreGlow)" strokeWidth="4" strokeLinecap="round"/>
                <path d="M370 125 C395 108,388 80,360 80 C338 80,330 100,342 118 C352 132,370 138,385 128" fill="none" stroke="url(#lyreGlow)" strokeWidth="4" strokeLinecap="round"/>
                <path d="M150 155 L350 155" stroke="url(#lyreGlow)" strokeWidth="5" strokeLinecap="round"/>
                <path d="M200 560 Q250 580,300 560" stroke="url(#lyreGlow)" strokeWidth="4" fill="none" strokeLinecap="round"/>
                {Array.from({length: 7}).map((_,i) => {
                  const x1 = 190 + i * 20;
                  const x2 = 210 + i * 12;
                  return <line key={i} x1={x1} y1={160} x2={x2} y2={552} stroke="rgba(200,230,255,0.6)" strokeWidth={i === 3 ? 2.2 : 1.2}/>;
                })}
                {[[140,125],[360,125],[250,555],[105,400],[395,400],[150,155],[350,155]].map((pt, i) => (
                  <circle key={i} cx={pt[0]} cy={pt[1]} r={i === 2 ? 6 : 4} fill="rgba(230,245,255,0.9)"/>
                ))}
              </svg>

              {/* strum beam across strings */}
              <div className={"absolute left-[36%] right-[26%] h-[3px] " + (scanStage !== "idle" ? "lyra-strum" : "")} style={{ top: "24%", background: "linear-gradient(90deg, transparent, rgba(220,240,255,0.95), transparent)", boxShadow: "0 0 14px rgba(200,230,255,0.7)" }} />

              {/* close button */}
              <button type="button" onClick={cancelScan} className="absolute -top-4 -right-16 w-12 h-12 rounded-full flex items-center justify-center text-xl font-black transition-all hover:scale-110" style={{ background: "rgba(239,68,68,0.35)", border: "2px solid rgba(239,68,68,0.7)", color: "#ffe4e6", boxShadow: "0 0 20px rgba(239,68,68,0.3)" }}>X</button>
            </div>
          </div>

          {/* status text at bottom */}
          <div className="absolute left-0 right-0 bottom-12 text-center pointer-events-none">
            <div className="text-xs tracking-[0.3em] font-bold" style={{ color: "rgba(180,220,255,0.7)" }}>LYRA SOUNDSCAN</div>
            <div className="text-2xl font-black mt-2">{scanStage === "listening" ? "Listening..." : scanStage === "analyzing" ? "Analyzing audio..." : scanStage === "matched" ? "Match Found" : scanStage === "error" ? "No Match" : "Ready"}</div>
            <div className="text-base mt-1" style={{ color: "rgba(255,255,255,0.6)" }}>{recordingStatus || (scanStage === "listening" ? `${scanCountdown}s remaining` : "Tap anywhere to cancel")}</div>
            {scanStage === "listening" && (
              <div className="mt-3 flex items-center justify-center gap-2">
                <span className="text-xs" style={{ color: "rgba(180,220,255,0.5)" }}>MIC</span>
                <div className="w-40 h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.1)" }}>
                  <div className="h-full rounded-full transition-all" style={{ width: `${audioLevel}%`, background: audioLevel > 50 ? "rgba(34,197,94,0.8)" : audioLevel > 20 ? "rgba(250,204,21,0.7)" : "rgba(239,68,68,0.6)" }} />
                </div>
                <span className="text-xs font-mono w-8" style={{ color: "rgba(255,255,255,0.4)" }}>{audioLevel}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
