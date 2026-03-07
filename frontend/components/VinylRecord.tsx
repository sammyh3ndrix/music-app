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
  const dragStartAngle = useRef(0);
  const dragStartProgress = useRef(0);
  const [rotation, setRotation] = useState(0);
  const rotationRef = useRef(0);
  const animFrameRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);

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
      // 33 RPM = 33.33 rotations per minute = 0.5556 rotations/sec = 200 deg/sec
      rotationRef.current += dt * 200;
      setRotation(rotationRef.current);
      animFrameRef.current = requestAnimationFrame(spin);
    };
    animFrameRef.current = requestAnimationFrame(spin);
    return () => { if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current); };
  }, [playing]);

  // Get angle from mouse/touch position relative to disc center
  const getAngle = useCallback((clientX: number, clientY: number) => {
    if (!discRef.current) return 0;
    const rect = discRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(clientY - cy, clientX - cx) * (180 / Math.PI);
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    // Only start drag on the outer ring area (not center album art click)
    const rect = discRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dist = Math.sqrt((e.clientX - cx) ** 2 + (e.clientY - cy) ** 2);
    const radius = rect.width / 2;
    // If clicking in the center 40%, treat as click, not drag
    if (dist < radius * 0.4) return;

    isDragging.current = true;
    dragStartAngle.current = getAngle(e.clientX, e.clientY);
    dragStartProgress.current = progress;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    e.preventDefault();
  }, [getAngle, progress]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!isDragging.current) return;
    const currentAngle = getAngle(e.clientX, e.clientY);
    let delta = currentAngle - dragStartAngle.current;
    // Normalize to -180..180
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    // Map rotation to progress: full rotation (360°) = 10% of track
    const progressDelta = (delta / 360) * 10;
    const newProgress = Math.max(0, Math.min(100, dragStartProgress.current + progressDelta));
    onSeek(newProgress);
    // Also rotate the disc visually
    rotationRef.current += delta - (getAngle(e.clientX, e.clientY) - dragStartAngle.current);
    setRotation(rotationRef.current + delta);
  }, [getAngle, onSeek]);

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    if (isDragging.current) {
      isDragging.current = false;
      lastTimeRef.current = performance.now();
    }
  }, []);

  const grooveCount = 32;
  const grooves = Array.from({ length: grooveCount }, (_, i) => {
    const pct = 52 + (i / grooveCount) * 46; // from 52% to 98% radius
    const opacity = 0.03 + (i % 3 === 0 ? 0.02 : 0);
    return `rgba(255,255,255,${opacity}) ${pct}%, transparent ${pct + 0.3}%`;
  }).join(", ");

  return (
    <div
      ref={discRef}
      className="vinyl-record-container relative select-none"
      style={{ width: size, height: size, cursor: isDragging.current ? "grabbing" : "grab" }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {/* The spinning disc */}
      <div
        className="vinyl-disc absolute inset-0 rounded-full"
        style={{
          transform: `rotate(${rotation}deg)`,
          transition: isDragging.current ? "none" : undefined,
          background: `
            radial-gradient(circle at center,
              transparent 0%,
              transparent 28%,
              rgba(20,20,30,0.95) 28.5%,
              rgba(10,10,18,1) 30%,
              rgba(15,15,25,1) 50%,
              rgba(8,8,15,1) 70%,
              rgba(12,12,22,1) 90%,
              rgba(5,5,12,1) 98%,
              transparent 100%
            ),
            repeating-conic-gradient(
              rgba(255,255,255,0.015) 0deg,
              transparent 2deg,
              transparent 8deg,
              rgba(255,255,255,0.01) 10deg
            )
          `,
          boxShadow: `
            0 0 0 3px rgba(40,35,60,0.8),
            0 24px 80px rgba(0,0,0,0.6),
            0 0 140px rgba(168,85,247,0.08),
            inset 0 0 60px rgba(0,0,0,0.4)
          `,
        }}
      >
        {/* Vinyl grooves overlay */}
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background: `radial-gradient(circle at center, transparent 29%, ${grooves}, transparent 99%)`,
            pointerEvents: "none",
          }}
        />

        {/* Vinyl shine/reflection */}
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            background: "linear-gradient(135deg, rgba(255,255,255,0.06) 0%, transparent 40%, transparent 60%, rgba(255,255,255,0.03) 100%)",
          }}
        />

        {/* Center label / album art */}
        <div
          className="absolute rounded-full overflow-hidden"
          style={{
            top: "22%",
            left: "22%",
            width: "56%",
            height: "56%",
            boxShadow: "0 0 20px rgba(0,0,0,0.5), inset 0 0 10px rgba(0,0,0,0.3)",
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
          {/* Center spindle dot */}
          <div
            className="absolute rounded-full"
            style={{
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              width: "8%",
              height: "8%",
              background: "radial-gradient(circle, rgba(60,50,80,1) 0%, rgba(30,25,50,1) 60%, rgba(20,15,35,1) 100%)",
              boxShadow: "0 0 4px rgba(0,0,0,0.6)",
            }}
          />
        </div>
      </div>

      {/* Tonearm */}
      <div
        className="absolute pointer-events-none"
        style={{
          top: "-4%",
          right: "-2%",
          width: "30%",
          height: "55%",
          transformOrigin: "85% 8%",
          transform: `rotate(${playing ? 18 + (progress / 100) * 12 : 5}deg)`,
          transition: isDragging.current ? "none" : "transform 0.8s cubic-bezier(0.4, 0, 0.2, 1)",
          zIndex: 10,
        }}
      >
        {/* Arm base/pivot */}
        <div
          className="absolute rounded-full"
          style={{
            top: "0",
            right: "0",
            width: "28px",
            height: "28px",
            background: "radial-gradient(circle, rgba(80,70,100,1), rgba(40,35,60,1))",
            boxShadow: "0 2px 10px rgba(0,0,0,0.5)",
          }}
        />
        {/* Arm shaft */}
        <div
          style={{
            position: "absolute",
            top: "12px",
            right: "12px",
            width: "3px",
            height: "85%",
            background: "linear-gradient(180deg, rgba(120,110,140,1), rgba(80,70,100,1))",
            transformOrigin: "top center",
            transform: "rotate(25deg)",
            borderRadius: "2px",
            boxShadow: "1px 1px 4px rgba(0,0,0,0.3)",
          }}
        />
        {/* Headshell / needle */}
        <div
          style={{
            position: "absolute",
            bottom: "0",
            left: "18%",
            width: "16px",
            height: "10px",
            background: "rgba(100,90,120,1)",
            borderRadius: "2px 2px 1px 1px",
            boxShadow: "0 2px 4px rgba(0,0,0,0.4)",
          }}
        />
      </div>

      {/* Progress indicator ring (subtle glow showing position) */}
      <svg
        className="absolute inset-0 pointer-events-none"
        viewBox="0 0 100 100"
        style={{ width: "100%", height: "100%", transform: "rotate(-90deg)" }}
      >
        <circle
          cx="50" cy="50" r="49"
          fill="none"
          stroke="rgba(168,85,247,0.15)"
          strokeWidth="0.5"
        />
        <circle
          cx="50" cy="50" r="49"
          fill="none"
          stroke="rgba(168,85,247,0.5)"
          strokeWidth="1"
          strokeDasharray={`${(progress / 100) * 307.9} 307.9`}
          strokeLinecap="round"
          style={{ transition: isDragging.current ? "none" : "stroke-dasharray 0.3s linear" }}
        />
      </svg>
    </div>
  );
}
