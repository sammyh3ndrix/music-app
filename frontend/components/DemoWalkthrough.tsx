"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

const TOUR_STEPS = [
  {
    page: "/dashboard",
    title: "Your Music HQ",
    text: "Your dashboard shows listening stats, recent activity, and personalized insights — all in one place.",
  },
  {
    page: "/search",
    title: "Smart Music Search",
    text: "Search any artist, track, or album. Get instant details, audio analysis, and deep artist profiles.",
  },
  {
    page: "/underground",
    title: "Discover Underground Gems",
    text: "Find hidden tracks, related artists, and deep cut albums from the underground. Set a follower cap to control how obscure you go.",
  },
  {
    page: "/compare",
    title: "Compare & Analyze",
    text: "Compare artists head-to-head, trace sound lineage between musicians, or do deep album comparisons with audio DNA analysis.",
  },
  {
    page: "/library",
    title: "Your Music Library",
    text: "Manage playlists, import from Spotify/YouTube/Apple Music, track your favorites, and organize your collection.",
  },
  {
    page: "/sync",
    title: "Cross-Platform Sync",
    text: "Connect Spotify, Apple Music, YouTube, SoundCloud, and Deezer. Sync playlists and listening data across all your platforms.",
  },
  {
    page: "/listen",
    title: "Listen & Explore",
    text: "Browse by genre, discover curated content, and play tracks directly. Your personal music exploration space.",
  },
  {
    page: "/stats",
    title: "Deep Listening Stats",
    text: "See your top artists, tracks, genre breakdowns, listening patterns, and taste evolution over time.",
  },
  {
    page: "/stats",
    title: "Ready to Explore!",
    text: "That\u2019s a quick overview! Feel free to click around and explore everything. Sign up for a full account to unlock all features.",
  },
];

const AUTO_ADVANCE_MS = 6000;

export default function DemoWalkthrough() {
  const router = useRouter();
  const [active, setActive] = useState(false);
  const [step, setStep] = useState(0);
  const [visible, setVisible] = useState(false); // controls fade
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);
  const autoRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Start walkthrough on event or localStorage flag
  useEffect(() => {
    const start = () => {
      if (!api.isDemoMode()) return;
      if (localStorage.getItem("demo_tour_done") === "1") return;
      setTimeout(() => {
        setStep(0);
        setActive(true);
      }, 600);
    };
    window.addEventListener("demo_walkthrough_start", start);
    // Poll for flag (handles missed events during navigation)
    const poll = setInterval(() => {
      if (localStorage.getItem("demo_walkthrough_pending")) {
        localStorage.removeItem("demo_walkthrough_pending");
        start();
      }
    }, 300);
    return () => { window.removeEventListener("demo_walkthrough_start", start); clearInterval(poll); };
  }, []);

  // Navigate & show tooltip when step changes
  useEffect(() => {
    if (!active) return;
    const s = TOUR_STEPS[step];
    setVisible(false);

    // Navigate to the step's page
    router.push(s.page);

    // Show tooltip after page loads
    timerRef.current = setTimeout(() => {
      setVisible(true);
      startAutoAdvance();
    }, 800);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      stopAutoAdvance();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, step]);

  const startAutoAdvance = useCallback(() => {
    stopAutoAdvance();
    // Reset progress bar animation
    if (progressRef.current) {
      progressRef.current.style.transition = "none";
      progressRef.current.style.width = "0%";
      // Force reflow
      void progressRef.current.offsetWidth;
      progressRef.current.style.transition = `width ${AUTO_ADVANCE_MS}ms linear`;
      progressRef.current.style.width = "100%";
    }
    autoRef.current = setTimeout(() => {
      if (step < TOUR_STEPS.length - 1) {
        setStep((s) => s + 1);
      } else {
        endTour();
      }
    }, AUTO_ADVANCE_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const stopAutoAdvance = () => {
    if (autoRef.current) {
      clearTimeout(autoRef.current);
      autoRef.current = null;
    }
  };

  const endTour = useCallback(() => {
    stopAutoAdvance();
    localStorage.setItem("demo_tour_done", "1");
    setActive(false);
    setVisible(false);
  }, []);

  const handleNext = () => {
    stopAutoAdvance();
    if (step < TOUR_STEPS.length - 1) {
      setStep((s) => s + 1);
    } else {
      endTour();
    }
  };

  if (!active) return null;

  const current = TOUR_STEPS[step];
  const isLast = step === TOUR_STEPS.length - 1;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 150,
        pointerEvents: "none",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        paddingBottom: 80,
      }}
    >
      {/* Tooltip card */}
      <div
        style={{
          pointerEvents: "auto",
          width: "100%",
          maxWidth: 440,
          margin: "0 16px",
          borderRadius: 16,
          background:
            "linear-gradient(165deg, rgba(17,24,39,.97) 0%, rgba(11,15,25,.99) 100%)",
          border: "1px solid rgba(139,92,246,.3)",
          boxShadow:
            "0 0 40px rgba(139,92,246,.15), 0 16px 32px rgba(0,0,0,.4)",
          overflow: "hidden",
          opacity: visible ? 1 : 0,
          transform: visible ? "translateY(0)" : "translateY(12px)",
          transition: "opacity .35s ease, transform .35s ease",
        }}
      >
        {/* Top accent bar */}
        <div
          style={{
            height: 3,
            background:
              "linear-gradient(90deg, #8b5cf6 0%, #ec4899 50%, #f59e0b 100%)",
          }}
        />

        {/* Content */}
        <div style={{ padding: "24px 28px" }}>
          {/* Step counter */}
          <div
            style={{
              fontSize: 11,
              fontWeight: 500,
              color: "rgba(255,255,255,.35)",
              marginBottom: 6,
              letterSpacing: "0.03em",
            }}
          >
            Step {step + 1} of {TOUR_STEPS.length}
          </div>

          {/* Title */}
          <h3
            style={{
              fontSize: 18,
              fontWeight: 700,
              color: "#f9fafb",
              margin: "0 0 8px",
            }}
          >
            {current.title}
          </h3>

          {/* Description */}
          <p
            style={{
              fontSize: 13,
              color: "var(--text-secondary, #9ca3af)",
              lineHeight: 1.6,
              margin: "0 0 20px",
            }}
          >
            {current.text}
          </p>

          {/* Progress dots */}
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              gap: 6,
              marginBottom: 18,
            }}
          >
            {TOUR_STEPS.map((_, i) => (
              <div
                key={i}
                style={{
                  width: i === step ? 8 : 5,
                  height: i === step ? 8 : 5,
                  borderRadius: "50%",
                  background:
                    i === step
                      ? "#8b5cf6"
                      : i < step
                        ? "rgba(139,92,246,.4)"
                        : "rgba(255,255,255,.15)",
                  transition: "all .25s ease",
                }}
              />
            ))}
          </div>

          {/* Buttons row */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <button
              onClick={endTour}
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 500,
                background: "transparent",
                border: "1px solid rgba(255,255,255,.1)",
                color: "rgba(255,255,255,.45)",
                cursor: "pointer",
                transition: "all .15s",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = "rgba(255,255,255,.25)";
                e.currentTarget.style.color = "rgba(255,255,255,.7)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = "rgba(255,255,255,.1)";
                e.currentTarget.style.color = "rgba(255,255,255,.45)";
              }}
            >
              Skip Tour
            </button>
            <button
              onClick={handleNext}
              style={{
                padding: "9px 24px",
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 700,
                background: "linear-gradient(135deg, #8b5cf6, #7c3aed)",
                border: "none",
                color: "#fff",
                cursor: "pointer",
                boxShadow: "0 4px 16px rgba(139,92,246,.3)",
                transition: "all .15s",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.boxShadow =
                  "0 4px 24px rgba(139,92,246,.45)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.boxShadow =
                  "0 4px 16px rgba(139,92,246,.3)";
              }}
            >
              {isLast ? "Start Exploring" : "Next"}
            </button>
          </div>
        </div>

        {/* Auto-advance progress bar */}
        <div
          style={{
            height: 2,
            background: "rgba(255,255,255,.05)",
            overflow: "hidden",
          }}
        >
          <div
            ref={progressRef}
            style={{
              height: "100%",
              width: "0%",
              background:
                "linear-gradient(90deg, #8b5cf6, #ec4899)",
            }}
          />
        </div>
      </div>
    </div>
  );
}
