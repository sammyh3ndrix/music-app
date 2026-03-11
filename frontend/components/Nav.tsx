"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { stopMiniPlayerAndClear } from "@/components/MiniPlayer";
import NotificationBell from "@/components/NotificationBell";

const HomeIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
    <polyline points="9 22 9 12 15 12 15 22"/>
  </svg>
);

const SearchIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2a4 4 0 0 1 4 4c0 1.5-.8 2.8-2 3.5L14 12H10l0-2.5A4 4 0 0 1 12 2z"/>
    <path d="M10 12h4v2a2 2 0 0 1-4 0v-2z"/>
    <circle cx="12" cy="18" r="1"/>
    <path d="M12 15v2"/>
  </svg>
);

const UndergroundIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
  </svg>
);

const StatsIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
  </svg>
);

const CompareIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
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
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
  </svg>
);

const PlaylistIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><path d="M15 8h4"/><path d="M15 11h4"/>
  </svg>
);

const ArtistIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 14l9-5-9-5-9 5 9 5z"/>
    <path d="M12 14v7"/>
    <path d="M3 9v7l9 5 9-5V9"/>
  </svg>
);

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: <HomeIcon /> },
  { href: "/for-artists", label: "For Artists", icon: <ArtistIcon /> },
  { href: "/search", label: "Search", icon: <SearchIcon /> },
  { href: "/listen", label: "Listen", icon: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>
    </svg>
  )},
  { href: "/underground", label: "Underground", icon: <UndergroundIcon /> },
  { href: "/stats", label: "Stats", icon: <StatsIcon /> },
  { href: "/compare", label: "Compare", icon: <CompareIcon /> },
  { href: "/library", label: "Library", icon: <PlaylistIcon /> },
  { href: "/sync", label: "Sync", icon: <SyncIcon /> },
  { href: "/labs", label: "Labs", icon: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 3h6v4l4 8H5l4-8V3z"/><path d="M5 15h14v2a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-2z"/><path d="M10 3v4"/><path d="M14 3v4"/>
    </svg>
  )},
];

/* 5 key tabs for mobile bottom bar */
const MOBILE_TAB_ITEMS = [
  { href: "/", label: "Home", icon: <HomeIcon /> },
  { href: "/search", label: "Search", icon: <SearchIcon /> },
  { href: "/library", label: "Library", icon: <PlaylistIcon /> },
  { href: "/stats", label: "Stats", icon: <StatsIcon /> },
];

const MoreIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="3" y1="6" x2="21" y2="6"/>
    <line x1="3" y1="12" x2="21" y2="12"/>
    <line x1="3" y1="18" x2="21" y2="18"/>
  </svg>
);

const MORE_MENU_ITEMS = NAV_ITEMS.filter(
  (item) => !MOBILE_TAB_ITEMS.some((tab) => tab.href === item.href)
);

export default function Nav() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuRefMobile = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.getMe?.().then(setUser).catch(() => {});
  }, []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const inDesktopMenu = menuRef.current?.contains(e.target as Node);
      const inMobileMenu = menuRefMobile.current?.contains(e.target as Node);
      if (!inDesktopMenu && !inMobileMenu) setMenuOpen(false);
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleLogout = () => {
    stopMiniPlayerAndClear();
    api.clearToken();
    setMenuOpen(false);
    router.push("/");
  };

  const handleNavClick = (e: React.MouseEvent, href: string) => {
    if (pathname === href) {
      e.preventDefault();
      window.dispatchEvent(new CustomEvent("nav-reset", { detail: { href } }));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      setTimeout(() => window.scrollTo({ top: 0 }), 50);
    }
  };

  const displayName = user?.display_name || user?.username?.split("@")[0] || "";
  const initial = displayName ? displayName[0].toUpperCase() : "?";

  const isMoreActive = MORE_MENU_ITEMS.some((item) => pathname === item.href);

  return (
    <>
      {/* ── Desktop top nav (hidden on mobile) ── */}
      <nav className="nav-desktop py-3" style={{
        borderBottom: "1px solid rgba(255,255,255,0.06)",
        background: "rgba(5,5,5,0.6)",
        backdropFilter: "blur(20px)",
        position: "relative",
        zIndex: 200,
      }}>
        <div className="flex items-center gap-6 nav-desktop-inner" style={{ padding: "0 40px" }}>
        <Link href="/" className="text-sm font-bold tracking-wide transition hover:text-white shrink-0" style={{ color: "var(--text-mid)" }}>
          <span style={{ color: "var(--accent)" }}>●</span>&nbsp;&nbsp;MUSIC PLATFORM
        </Link>

        <div className="flex items-center gap-1.5 flex-1 justify-center">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={(e) => handleNavClick(e, item.href)}
                className="group/nav relative flex items-center justify-center rounded-lg transition-all duration-200"
                style={{
                  color: active ? "var(--accent)" : "var(--text-dim)",
                  background: active ? "rgba(139,92,246,0.1)" : "transparent",
                  border: active ? "1px solid rgba(139,92,246,0.3)" : "1px solid transparent",
                  padding: "8px 10px",
                  overflow: "hidden",
                  maxWidth: 40,
                  minHeight: 44,
                  transition: "max-width 0.3s cubic-bezier(0.4,0,0.2,1), background 0.2s, border-color 0.2s, color 0.2s, padding 0.3s cubic-bezier(0.4,0,0.2,1)",
                }}
                onMouseEnter={(e) => {
                  const el = e.currentTarget;
                  el.style.maxWidth = "200px";
                  el.style.padding = "8px 12px";
                  if (!active) {
                    el.style.background = "rgba(139,92,246,0.08)";
                    el.style.color = "var(--accent)";
                  }
                }}
                onMouseLeave={(e) => {
                  const el = e.currentTarget;
                  el.style.maxWidth = "40px";
                  el.style.padding = "8px 10px";
                  if (!active) {
                    el.style.background = "transparent";
                    el.style.color = "var(--text-dim)";
                  }
                }}
              >
                <span className="flex shrink-0">{item.icon}</span>
                <span
                  className="text-[12px] font-medium whitespace-nowrap overflow-hidden ml-0 opacity-0 group-hover/nav:ml-3 group-hover/nav:opacity-100"
                  style={{ transition: "opacity 0.2s ease 0.1s, margin 0.3s cubic-bezier(0.4,0,0.2,1)" }}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <NotificationBell />
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold transition-all duration-200"
              style={{
                background: menuOpen ? "rgba(139,92,246,0.3)" : "rgba(139,92,246,0.2)",
                color: "var(--accent, #8b5cf6)",
                border: menuOpen ? "1px solid rgba(139,92,246,0.5)" : "1px solid transparent",
              }}
            >
              {initial}
            </button>

            {menuOpen && (
              <div
                className="absolute right-0 top-full mt-2 w-56 rounded-xl overflow-hidden z-[100]"
                style={{
                  background: "rgba(12,12,16,0.98)",
                  border: "1px solid rgba(139,92,246,0.2)",
                  boxShadow: "0 12px 40px rgba(0,0,0,0.5)",
                }}
              >
                {/* User info */}
                <div className="px-4 py-3" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                  <p className="text-sm font-semibold">{displayName || "User"}</p>
                  {user?.email && (
                    <p className="text-[11px] mt-0.5" style={{ color: "var(--text-dim)" }}>{user.email}</p>
                  )}
                </div>

                {/* Menu items */}
                <div className="py-1">
                  {[
                    { label: "Dashboard", href: "/dashboard" },
                    { label: "Profile & Settings", href: "/profile" },
                  ].map((item) => (
                    <button
                      key={item.href}
                      onClick={() => { setMenuOpen(false); router.push(item.href); }}
                      className="block w-full text-left px-4 py-2 text-[12px] font-medium transition-colors duration-150"
                      style={{ color: "rgba(255,255,255,0.7)", background: "none", border: "none", cursor: "pointer", minHeight: 44 }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.04)"; e.currentTarget.style.color = "rgba(255,255,255,0.95)"; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "rgba(255,255,255,0.7)"; }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {/* Logout */}
                <div style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
                  <button
                    onClick={handleLogout}
                    className="w-full text-left px-4 py-2 text-[12px] font-medium transition-colors duration-150"
                    style={{ color: "rgba(255,255,255,0.5)", minHeight: 44 }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.04)"; e.currentTarget.style.color = "rgba(255,255,255,0.8)"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "rgba(255,255,255,0.5)"; }}
                  >
                    Log out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
        </div>
      </nav>

      {/* ── Mobile top bar (logo + avatar, visible < 768px) ── */}
      <div className="nav-mobile-top" style={{
        borderBottom: "1px solid rgba(255,255,255,0.06)",
        background: "rgba(5,5,5,0.6)",
        backdropFilter: "blur(20px)",
        position: "relative",
        zIndex: 200,
      }}>
        <div className="flex items-center justify-between" style={{ padding: "10px 16px" }}>
          <Link href="/" className="text-sm font-bold tracking-wide transition hover:text-white" style={{ color: "var(--text-mid)" }}>
            <span style={{ color: "var(--accent)" }}>●</span>&nbsp;&nbsp;MUSIC PLATFORM
          </Link>
          <div className="flex items-center gap-3">
            <NotificationBell />
            <div className="relative" ref={menuRefMobile}>
              <button
                onClick={() => setMenuOpen(!menuOpen)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold transition-all duration-200"
                style={{
                  background: menuOpen ? "rgba(139,92,246,0.3)" : "rgba(139,92,246,0.2)",
                  color: "var(--accent, #8b5cf6)",
                  border: menuOpen ? "1px solid rgba(139,92,246,0.5)" : "1px solid transparent",
                }}
              >
                {initial}
              </button>
              {menuOpen && (
                <div
                  className="absolute right-0 top-full mt-2 w-56 rounded-xl overflow-hidden z-[100]"
                  style={{
                    background: "rgba(12,12,16,0.98)",
                    border: "1px solid rgba(139,92,246,0.2)",
                    boxShadow: "0 12px 40px rgba(0,0,0,0.5)",
                  }}
                >
                  <div className="px-4 py-3" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                    <p className="text-sm font-semibold">{displayName || "User"}</p>
                    {user?.email && (
                      <p className="text-[11px] mt-0.5" style={{ color: "var(--text-dim)" }}>{user.email}</p>
                    )}
                  </div>
                  <div className="py-1">
                    {[
                      { label: "Dashboard", href: "/dashboard" },
                      { label: "Profile & Settings", href: "/profile" },
                    ].map((item) => (
                      <button key={item.href} onClick={() => { setMenuOpen(false); router.push(item.href); }}
                        className="block w-full text-left px-4 py-2.5 text-[13px] font-medium" style={{ color: "rgba(255,255,255,0.7)", background: "none", border: "none", cursor: "pointer", minHeight: 44 }}>
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <div style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
                    <button onClick={handleLogout} className="w-full text-left px-4 py-2.5 text-[13px] font-medium" style={{ color: "rgba(255,255,255,0.5)", minHeight: 44 }}>
                      Log out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Mobile bottom tab bar (visible < 768px) ── */}
      <div className="nav-mobile-bottom" ref={moreRef}>
        <div className="flex items-center justify-around" style={{ height: "100%" }}>
          {MOBILE_TAB_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={(e) => handleNavClick(e, item.href)}
                className="flex flex-col items-center justify-center gap-0.5"
                style={{
                  color: active ? "var(--accent)" : "var(--text-dim)",
                  minWidth: 56,
                  minHeight: 44,
                  transition: "color 0.2s",
                }}
              >
                <span className="flex">{item.icon}</span>
                <span className="text-[10px] font-medium">{item.label}</span>
              </Link>
            );
          })}
          {/* More button */}
          <button
            onClick={() => setMoreOpen(!moreOpen)}
            className="flex flex-col items-center justify-center gap-0.5"
            style={{
              color: isMoreActive || moreOpen ? "var(--accent)" : "var(--text-dim)",
              minWidth: 56,
              minHeight: 44,
              transition: "color 0.2s",
              background: "none",
              border: "none",
            }}
          >
            <span className="flex"><MoreIcon /></span>
            <span className="text-[10px] font-medium">More</span>
          </button>
        </div>

        {/* More menu overlay */}
        {moreOpen && (
          <div
            className="absolute bottom-full left-0 right-0 rounded-t-2xl overflow-hidden z-[100]"
            style={{
              background: "rgba(12,12,16,0.98)",
              border: "1px solid rgba(139,92,246,0.15)",
              borderBottom: "none",
              boxShadow: "0 -8px 30px rgba(0,0,0,0.5)",
              backdropFilter: "blur(20px)",
            }}
          >
            <div className="py-2 px-2">
              <div className="grid grid-cols-3 gap-1">
                {MORE_MENU_ITEMS.map((item) => {
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMoreOpen(false)}
                      className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl transition-colors"
                      style={{
                        color: active ? "var(--accent)" : "rgba(255,255,255,0.65)",
                        background: active ? "rgba(139,92,246,0.1)" : "transparent",
                      }}
                    >
                      <span className="flex">{item.icon}</span>
                      <span className="text-[11px] font-medium">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
