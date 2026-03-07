"use client";
import React, { useRef, useState, useCallback, useEffect } from "react";

interface VinylRecordProps {
  artwork?: string;
  playing: boolean;
  progress: number; // 0-100
  duration: number; // total seconds
  onSeek: (pct: number) => void;
  onScrubStart?: () => void;
  onScrubEnd?: () => void;
  onClick?: () => void;
  size?: string;
}

// Vinyl scratch sound generator using Web Audio API
class ScratchEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;

  init() {
    if (this.ctx) return;
    try {
      this.ctx = new AudioContext();
      // Generate vinyl noise buffer (crackle/hiss)
      const sampleRate = this.ctx.sampleRate;
      const length = sampleRate * 2; // 2 seconds of noise
      this.noiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        // Blend white noise with filtered bursts for vinyl character
        const white = (Math.random() * 2 - 1);
        const burst = Math.random() < 0.003 ? (Math.random() * 2 - 1) * 3 : 0; // occasional pops
        data[i] = white * 0.3 + burst;
      }
    } catch {}
  }

  play(direction: "forward" | "backward", velocity: number) {
    if (!this.ctx || !this.noiseBuffer) return;
    this.stop();

    try {
      // Resume context if suspended
      if (this.ctx.state === "suspended") this.ctx.resume();

      const source = this.ctx.createBufferSource();
      source.buffer = this.noiseBuffer;
      source.loop = true;

      // Playback rate based on direction and velocity
      const speed = Math.min(Math.abs(velocity) * 0.8, 3);
      source.playbackRate.value = direction === "backward" ? Math.max(0.1, speed * 0.6) : Math.max(0.3, speed);

      // Filter — backward gets more muffled, forward gets brighter
      this.filterNode = this.ctx.createBiquadFilter();
      this.filterNode.type = "lowpass";
      this.filterNode.frequency.value = direction === "backward" ? 800 + speed * 400 : 2000 + speed * 1500;
      this.filterNode.Q.value = 1.5;

      // Gain based on velocity
      this.gainNode = this.ctx.createGain();
      const vol = Math.min(0.15, Math.abs(velocity) * 0.04);
      this.gainNode.gain.value = vol;

      source.connect(this.filterNode);
      this.filterNode.connect(this.gainNode);
      this.gainNode.connect(this.ctx.destination);
      source.start();

      this.activeSource = source;
    } catch {}
  }

  updateVelocity(direction: "forward" | "backward", velocity: number) {
    if (!this.activeSource || !this.gainNode || !this.filterNode) return;
    try {
      const speed = Math.min(Math.abs(velocity) * 0.8, 3);
      this.activeSource.playbackRate.value = direction === "backward" ? Math.max(0.1, speed * 0.6) : Math.max(0.3, speed);
      this.filterNode.frequency.value = direction === "backward" ? 800 + speed * 400 : 2000 + speed * 1500;
      const vol = Math.min(0.15, Math.abs(velocity) * 0.04);
      this.gainNode.gain.value = vol;
    } catch {}
  }

  stop() {
    try {
      if (this.activeSource) {
        this.activeSource.stop();
        this.activeSource.disconnect();
      }
    } catch {}
    this.activeSource = null;
  }

  destroy() {
    this.stop();
    try { this.ctx?.close(); } catch {}
    this.ctx = null;
  }
}

export default function VinylRecord({
  artwork, playing, progress, duration, onSeek, onScrubStart, onScrubEnd, onClick, size = "min(420px, 38vw)"
}: VinylRecordProps) {
  const discRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);
  const lastAngle = useRef(0);
  const lastMoveTime = useRef(0);
  const velocity = useRef(0); // degrees per second
  const [rotation, setRotation] = useState(0);
  const rotationRef = useRef(0);
  const animFrameRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const [dragging, setDragging] = useState(false);
  const scratchRef = useRef<ScratchEngine | null>(null);
  const wasPlayingRef = useRef(false);
  const [scrubDirection, setScrubDirection] = useState<"forward" | "backward" | null>(null);

  // Initialize scratch engine on mount
  useEffect(() => {
    return () => {
      scratchRef.current?.destroy();
    };
  }, []);

  // Continuous spin animation when playing
  useEffect(() => {
    if (!playing || isDragging.current) {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      return;
    }
    lastTimeRef.current = performance.now();
    const spin = (now: number) => {
      if (isDragging.current) {
        animFrameRef.current = requestAnimationFrame(spin);
        return;
      }
      const dt = (now - lastTimeRef.current) / 1000;
      lastTimeRef.current = now;
      rotationRef.current += dt * 200;
      setRotation(rotationRef.current);
      animFrameRef.current = requestAnimationFrame(spin);
    };
    animFrameRef.current = requestAnimationFrame(spin);
    return () => { if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current); };
  }, [playing]);

  const getAngle = useCallback((clientX: number, clientY: number) => {
    if (!discRef.current) return 0;
    const rect = discRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(clientY - cy, clientX - cx) * (180 / Math.PI);
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    const rect = discRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dist = Math.sqrt((e.clientX - cx) ** 2 + (e.clientY - cy) ** 2);
    const radius = rect.width / 2;
    if (dist < radius * 0.35) return;

    // Initialize scratch engine on first interaction (needs user gesture)
    if (!scratchRef.current) {
      scratchRef.current = new ScratchEngine();
      scratchRef.current.init();
    }

    isDragging.current = true;
    wasPlayingRef.current = playing;
    setDragging(true);
    lastAngle.current = getAngle(e.clientX, e.clientY);
    lastMoveTime.current = performance.now();
    velocity.current = 0;
    onScrubStart?.();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    e.preventDefault();
  }, [getAngle, playing, onScrubStart]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!isDragging.current) return;
    const now = performance.now();
    const currentAngle = getAngle(e.clientX, e.clientY);
    let delta = currentAngle - lastAngle.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    lastAngle.current = currentAngle;

    // Calculate velocity (degrees per second)
    const dt = (now - lastMoveTime.current) / 1000;
    lastMoveTime.current = now;
    if (dt > 0) {
      velocity.current = velocity.current * 0.3 + (delta / dt) * 0.7; // smoothed
    }

    // Rotate disc
    rotationRef.current += delta;
    setRotation(rotationRef.current);

    // Determine direction
    const dir = delta > 0 ? "forward" : "backward";
    setScrubDirection(dir);

    // Play/update scratch sound
    const absVelocity = Math.abs(velocity.current) / 360; // normalize to rotations/sec
    if (absVelocity > 0.02) {
      if (scratchRef.current) {
        if (scratchRef.current["activeSource"]) {
          scratchRef.current.updateVelocity(dir, absVelocity);
        } else {
          scratchRef.current.play(dir, absVelocity);
        }
      }
    }

    // Seek: full rotation (360°) = 15% of track
    const progressDelta = (delta / 360) * 15;
    const newProgress = Math.max(0, Math.min(100, progress + progressDelta));
    onSeek(newProgress);
  }, [getAngle, onSeek, progress]);

  const handlePointerUp = useCallback(() => {
    if (isDragging.current) {
      isDragging.current = false;
      setDragging(false);
      setScrubDirection(null);
      velocity.current = 0;
      lastTimeRef.current = performance.now();
      scratchRef.current?.stop();
      onScrubEnd?.();
    }
  }, [onScrubEnd]);

  const grooveCount = 36;
  const grooves = Array.from({ length: grooveCount }, (_, i) => {
    const pct = 50 + (i / grooveCount) * 48;
    const opacity = 0.025 + (i % 4 === 0 ? 0.02 : 0);
    return `rgba(255,255,255,${opacity}) ${pct}%, transparent ${pct + 0.25}%`;
  }).join(", ");

  return (
    <div
      ref={discRef}
      className="vinyl-record-container relative select-none touch-none"
      style={{ width: size, height: size, cursor: dragging ? "grabbing" : "grab" }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {/* The spinning disc */}
      <div
        className="vinyl-disc absolute inset-0 rounded-full will-change-transform"
        style={{
          transform: `rotate(${rotation}deg)`,
          background: `
            radial-gradient(circle at center,
              transparent 0%,
              transparent 26%,
              rgba(20,20,30,0.95) 26.5%,
              rgba(10,10,18,1) 28%,
              rgba(18,16,28,1) 45%,
              rgba(10,10,18,1) 60%,
              rgba(14,12,24,1) 78%,
              rgba(8,8,15,1) 92%,
              rgba(5,5,12,1) 98%,
              transparent 100%
            ),
            repeating-conic-gradient(
              rgba(255,255,255,0.012) 0deg,
              transparent 1.5deg,
              transparent 6deg,
              rgba(255,255,255,0.008) 8deg
            )
          `,
          boxShadow: `
            0 0 0 2px rgba(40,35,60,0.6),
            0 20px 60px rgba(0,0,0,0.5),
            0 0 100px rgba(168,85,247,0.06),
            inset 0 0 50px rgba(0,0,0,0.3)
          `,
        }}
      >
        {/* Vinyl grooves */}
        <div className="absolute inset-0 rounded-full pointer-events-none"
          style={{ background: `radial-gradient(circle at center, transparent 27%, ${grooves}, transparent 99%)` }} />

        {/* Light reflection */}
        <div className="absolute inset-0 rounded-full pointer-events-none"
          style={{ background: "linear-gradient(160deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.02) 25%, transparent 45%, transparent 65%, rgba(255,255,255,0.025) 85%, transparent 100%)" }} />

        {/* Center label / album art */}
        <div className="absolute rounded-full overflow-hidden"
          style={{ top: "20%", left: "20%", width: "60%", height: "60%", boxShadow: "0 0 24px rgba(0,0,0,0.6), inset 0 0 12px rgba(0,0,0,0.2)" }}
          onClick={(e) => { e.stopPropagation(); if (!isDragging.current && onClick) onClick(); }}
        >
          {artwork ? (
            <img src={artwork} alt="" className="w-full h-full object-cover" style={{ cursor: "pointer" }} draggable={false} />
          ) : (
            <div className="w-full h-full flex items-center justify-center"
              style={{ background: "linear-gradient(135deg, rgba(168,85,247,0.2), rgba(139,92,246,0.1))" }}>
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="1.5">
                <path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>
            </div>
          )}
          <div className="absolute rounded-full"
            style={{ top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: "7%", height: "7%",
              background: "radial-gradient(circle, rgba(50,45,70,1) 0%, rgba(25,20,40,1) 70%)",
              boxShadow: "0 0 6px rgba(0,0,0,0.8), inset 0 0 2px rgba(255,255,255,0.1)" }} />
        </div>
      </div>

      {/* Scrub direction indicator */}
      {dragging && scrubDirection && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-20">
          <div className="flex items-center gap-2 px-4 py-2 rounded-full"
            style={{ background: "rgba(0,0,0,0.6)", backdropFilter: "blur(8px)", border: "1px solid rgba(168,85,247,0.3)" }}>
            <span style={{ fontSize: 18 }}>{scrubDirection === "backward" ? "⏪" : "⏩"}</span>
            <span className="text-sm font-bold" style={{ color: "rgba(168,85,247,0.9)" }}>
              {scrubDirection === "backward" ? "Rewind" : "Fast Forward"}
            </span>
          </div>
        </div>
      )}

      {/* Progress ring */}
      <svg className="absolute inset-0 pointer-events-none" viewBox="0 0 100 100"
        style={{ width: "100%", height: "100%", transform: "rotate(-90deg)" }}>
        <circle cx="50" cy="50" r="49.5" fill="none" stroke="rgba(168,85,247,0.1)" strokeWidth="0.4" />
        <circle cx="50" cy="50" r="49.5" fill="none" stroke="rgba(168,85,247,0.45)" strokeWidth="0.8"
          strokeDasharray={`${(progress / 100) * 311} 311`} strokeLinecap="round"
          style={{ transition: dragging ? "none" : "stroke-dasharray 0.3s linear" }} />
      </svg>
    </div>
  );
}
