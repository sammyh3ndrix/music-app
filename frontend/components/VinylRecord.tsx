"use client";
import React, { useRef, useState, useCallback, useEffect } from "react";

interface VinylRecordProps {
  artwork?: string;
  playing: boolean;
  progress: number; // 0-100
  onSeek: (pct: number) => void;
  onClick?: () => void;
  size?: string; // CSS value like "min(420px, 38vw)"
}

export default function VinylRecord({ artwork, playing, progress, onSeek, onClick, size = "min(420px, 38vw)" }: VinylRecordProps) {
  const discRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);
  const lastAngle = useRef(0);
  const accumulatedDelta = useRef(0);
  const [rotation, setRotation] = useState(0);
  const rotationRef = useRef(0);
  const animFrameRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const [dragging, setDragging] = useState(false); // for cursor style re-render

  // Continuous spin animation when playing
  useEffect(() => {
    if (!playing) {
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
      // 33 RPM ≈ 200 deg/sec
      rotationRef.current += dt * 200;
      setRotation(rotationRef.current);
      animFrameRef.current = requestAnimationFrame(spin);
    };
    animFrameRef.current = requestAnimationFrame(spin);
    return () => { if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current); };
  }, [playing]);

  // Get angle from pointer position relative to disc center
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
    // Center 35% = click (close full screen), outer = drag to seek
    if (dist < radius * 0.35) return;

    isDragging.current = true;
    setDragging(true);
    lastAngle.current = getAngle(e.clientX, e.clientY);
    accumulatedDelta.current = 0;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    e.preventDefault();
  }, [getAngle]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!isDragging.current) return;
    const currentAngle = getAngle(e.clientX, e.clientY);
    let delta = currentAngle - lastAngle.current;
    // Normalize to -180..180
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    lastAngle.current = currentAngle;

    // Accumulate rotation for smooth visual feedback
    accumulatedDelta.current += delta;
    rotationRef.current += delta;
    setRotation(rotationRef.current);

    // Map: full rotation (360°) = 15% of track — feels natural
    const progressDelta = (delta / 360) * 15;
    const currentProgress = progress + progressDelta;
    const clamped = Math.max(0, Math.min(100, currentProgress));
    onSeek(clamped);
  }, [getAngle, onSeek, progress]);

  const handlePointerUp = useCallback(() => {
    if (isDragging.current) {
      isDragging.current = false;
      setDragging(false);
      lastTimeRef.current = performance.now();
    }
  }, []);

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
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            background: `radial-gradient(circle at center, transparent 27%, ${grooves}, transparent 99%)`,
          }}
        />

        {/* Light reflection sweep */}
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            background: `
              linear-gradient(
                160deg,
                rgba(255,255,255,0.07) 0%,
                rgba(255,255,255,0.02) 25%,
                transparent 45%,
                transparent 65%,
                rgba(255,255,255,0.025) 85%,
                transparent 100%
              )
            `,
          }}
        />

        {/* Center label / album art */}
        <div
          className="absolute rounded-full overflow-hidden"
          style={{
            top: "20%",
            left: "20%",
            width: "60%",
            height: "60%",
            boxShadow: "0 0 24px rgba(0,0,0,0.6), inset 0 0 12px rgba(0,0,0,0.2)",
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (!isDragging.current && onClick) onClick();
          }}
        >
          {artwork ? (
            <img
              src={artwork}
              alt=""
              className="w-full h-full object-cover"
              style={{ cursor: "pointer" }}
              draggable={false}
            />
          ) : (
            <div
              className="w-full h-full flex items-center justify-center"
              style={{ background: "linear-gradient(135deg, rgba(168,85,247,0.2), rgba(139,92,246,0.1))" }}
            >
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="1.5">
                <path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />
              </svg>
            </div>
          )}
          {/* Center spindle */}
          <div
            className="absolute rounded-full"
            style={{
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              width: "7%",
              height: "7%",
              background: "radial-gradient(circle, rgba(50,45,70,1) 0%, rgba(25,20,40,1) 70%)",
              boxShadow: "0 0 6px rgba(0,0,0,0.8), inset 0 0 2px rgba(255,255,255,0.1)",
            }}
          />
        </div>
      </div>

      {/* Progress ring */}
      <svg
        className="absolute inset-0 pointer-events-none"
        viewBox="0 0 100 100"
        style={{ width: "100%", height: "100%", transform: "rotate(-90deg)" }}
      >
        <circle
          cx="50" cy="50" r="49.5"
          fill="none"
          stroke="rgba(168,85,247,0.1)"
          strokeWidth="0.4"
        />
        <circle
          cx="50" cy="50" r="49.5"
          fill="none"
          stroke="rgba(168,85,247,0.45)"
          strokeWidth="0.8"
          strokeDasharray={`${(progress / 100) * 311} 311`}
          strokeLinecap="round"
          style={{ transition: dragging ? "none" : "stroke-dasharray 0.3s linear" }}
        />
      </svg>
    </div>
  );
}
