"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api";
import { useRouter } from "next/navigation";
import { stopMiniPlayerAndClear } from "@/components/MiniPlayer";
import NotificationBell from "@/components/NotificationBell";

const HomeIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
    <polyline points="9 22 9 12 15 12 15 22"/>
  </svg>
);

const SearchIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2a4 4 0 0 1 4 4c0 1.5-.8 2.8-2 3.5L14 12H10l0-2.5A4 4 0 0 1 12 2z"/>
    <path d="M10 12h4v2a2 2 0 0 1-4 0v-2z"/>
    <circle cx="12" cy="18" r="1"/>
    <path d="M12 15v2"/>
  </svg>
);

const UndergroundIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
  </svg>
);

const StatsIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
  </svg>
);

const CompareIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 3h5v5"/>
    <path d="M8 3H3v5"/>
    <path d="M21 3l-7 7"/>
    <path d="M3 3l7 7"/>
    <path d="M16 21h5v-5"/>
    <path d="M8 21H3v-5"/>
    <path d="M21 21l-7-7"/>
    <path d="M3 21l7-7"/>
  </svg>
);

const SyncIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
  </svg>
);


const PlaylistIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><path d="M15 8h4"/><path d="M15 11h4"/>
  </svg>
);const ArtistIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 14l9-5-9-5-9 5 9 5z"/>
    <path d="M12 14v7"/>
    <path d="M3 9v7l9 5 9-5V9"/>
  </svg>
);


const HistoryIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/>
    <polyline points="12,6 12,12 16,14"/>
  </svg>
);

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: <HomeIcon /> },
  { href: "/for-artists", label: "For Artists", icon: <ArtistIcon /> },
  { href: "/search", label: "Search", icon: <SearchIcon /> },
  { href: "/listen", label: "Listen", icon: (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>
    </svg>
  )},
  { href: "/underground", label: "Underground", icon: <UndergroundIcon /> },
  { href: "/stats", label: "Stats", icon: <StatsIcon /> },
  { href: "/history", label: "History", icon: <HistoryIcon /> },
  { href: "/compare", label: "Compare", icon: <CompareIcon /> },
  { href: "/playlists", label: "Library", icon: <PlaylistIcon /> },
  { href: "/sync", label: "Sync", icon: <SyncIcon /> },
  { href: "/labs", label: "Labs", icon: (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 3h6v4l4 8H5l4-8V3z"/><path d="M5 15h14v2a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-2z"/><path d="M10 3v4"/><path d="M14 3v4"/>
    </svg>
  )},
];

export default function Nav() {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = () => {
    stopMiniPlayerAndClear();
    api.clearToken();
    router.push("/");
  };

  return (
    <nav className="flex items-center justify-between px-12 py-7" style={{
      borderBottom: "1px solid var(--card-border)",
      background: "rgba(5,5,5,0.5)",
      backdropFilter: "blur(20px)",
    }}>
      <Link href="/" className="text-lg font-bold tracking-wide transition hover:text-white" style={{ color: "var(--text-mid)" }}>
        <span style={{ color: "var(--accent)" }}>●</span>&nbsp;&nbsp;MUSIC PLATFORM
      </Link>

      <div className="flex items-center gap-1.5">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={(e) => {
                if (pathname === item.href) {
                  e.preventDefault();
                  // Reset page state (e.g., clear search results) and scroll to top
                  window.dispatchEvent(new CustomEvent("nav-reset", { detail: { href: item.href } }));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                } else {
                  // Navigating to a different page — scroll to top after navigation
                  setTimeout(() => window.scrollTo({ top: 0 }), 50);
                }
              }}
              className="flex items-center gap-3 px-8 py-4 text-[22px] font-bold rounded-2xl transition-all duration-200 backdrop-blur-lg hover:scale-[1.02]"
              style={{
                color: active ? "white" : "var(--text-dim)",
                background: active ? "linear-gradient(135deg, rgba(168,85,247,0.22), rgba(217,70,239,0.14))" : "rgba(255,255,255,0.04)",
                border: active ? "1px solid rgba(168,85,247,0.5)" : "1px solid rgba(255,255,255,0.08)",
                boxShadow: active ? "0 0 0 1px rgba(168,85,247,0.2), 0 12px 30px rgba(168,85,247,0.2)" : "none",
              }}
            >
              <span style={{ color: active ? "var(--accent)" : "inherit", display: "flex" }}>{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </div>

      <div className="flex items-center gap-3">
        <NotificationBell />
        <Link href="/dashboard" className="btn-primary-nav">
          Dashboard
        </Link>
        <button
          onClick={handleLogout}
          className="px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 hover:scale-[1.03]"
          style={{
            background: "rgba(239,68,68,0.15)",
            border: "1px solid rgba(239,68,68,0.35)",
            color: "#fecaca",
          }}
        >
          Logout
        </button>
      </div>
    </nav>
  );
}





