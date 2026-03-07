"use client";


const SIDEBAR_LINKS = [
  { label: "Dashboard", icon: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-4 0a1 1 0 01-1-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 01-1 1" },
  { label: "My Tracks", icon: "M9 19V6l12-3v13M9 19c0 1.1-1.3 2-3 2s-3-.9-3-2 1.3-2 3-2 3 .9 3 2zm12-3c0 1.1-1.3 2-3 2s-3-.9-3-2 1.3-2 3-2 3 .9 3 2z" },
  { label: "Albums", icon: "M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" },
  { label: "Audience", icon: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" },
  { label: "Royalties", icon: "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" },
  { label: "Collabs", icon: "M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" },
  { label: "Labs", icon: "M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" },
];

interface Props {
  displayName: string;
  active: string;
  onSelect: (label: string) => void;
}

export default function ArtistSidebar({ displayName, active, onSelect }: Props) {
  const iconSize = 22;
  const pad = 11; // (46 - 24) / 2 to center 24px icon in 46px bar

  return (
    <aside
      className="group/sidebar hidden md:flex shrink-0 sticky top-[68px] self-start overflow-hidden flex-col"
      style={{
        border: "1px solid rgba(139,92,246,0.25)",
        borderRadius: 12,
        marginLeft: 10,
        marginTop: 10,
        maxHeight: "calc(100vh - 78px)",
        width: 46,
        transition: "width 0.25s cubic-bezier(0.4,0,0.2,1)",
        background: "rgba(139,92,246,0.03)",
      }}
      onMouseEnter={(e) => { e.currentTarget.style.width = "200px"; }}
      onMouseLeave={(e) => { e.currentTarget.style.width = "46px"; }}
    >
      {/* Avatar row — same padding as icons so it aligns */}
      <div
        className="flex items-center gap-3 overflow-hidden cursor-default"
        style={{ padding: `10px ${pad}px`, borderBottom: "1px solid rgba(139,92,246,0.15)" }}
      >
        <div
          className="shrink-0 rounded-full flex items-center justify-center text-xs font-semibold"
          style={{ width: iconSize, height: iconSize, background: "rgba(139,92,246,0.3)", color: "var(--accent, #8b5cf6)" }}
        >
          {displayName[0].toUpperCase()}
        </div>
        <span
          className="text-[13px] font-semibold whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100"
          style={{ transition: "opacity 0.2s ease 0.05s", color: "rgba(255,255,255,0.9)" }}
        >
          {displayName}
        </span>
      </div>

      {/* Nav links */}
      <nav className="flex flex-col py-1.5 flex-1">
        {SIDEBAR_LINKS.map((link) => {
          const isActive = active === link.label;
          return (
            <button
              key={link.label}
              onClick={() => onSelect(link.label)}
              className="flex items-center gap-3 overflow-hidden transition-colors duration-150"
              style={{
                padding: `8px ${pad}px`,
                background: isActive ? "rgba(139,92,246,0.12)" : "transparent",
                color: isActive ? "var(--accent, #8b5cf6)" : "rgba(255,255,255,0.7)",
                borderLeft: isActive ? "2px solid var(--accent, #8b5cf6)" : "2px solid transparent",
              }}
              onMouseEnter={(e) => { if (!isActive) { e.currentTarget.style.background = "rgba(255,255,255,0.05)"; e.currentTarget.style.color = "rgba(255,255,255,0.95)"; } }}
              onMouseLeave={(e) => { if (!isActive) { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "rgba(255,255,255,0.7)"; } }}
            >
              <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                <path d={link.icon} />
              </svg>
              <span
                className="text-[13px] font-medium whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100"
                style={{ transition: "opacity 0.2s ease 0.05s" }}
              >
                {link.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Upload */}
      <div style={{ borderTop: "1px solid rgba(139,92,246,0.15)" }}>
        <button
          onClick={() => onSelect("My Tracks")}
          className="flex items-center gap-3 w-full overflow-hidden transition-colors duration-150"
          style={{ padding: `10px ${pad}px`, color: "var(--accent, #8b5cf6)" }}
          onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(139,92,246,0.12)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
        >
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
            <path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
          </svg>
          <span
            className="text-[13px] font-medium whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100"
            style={{ transition: "opacity 0.2s ease 0.05s" }}
          >
            Upload
          </span>
        </button>
      </div>
    </aside>
  );
}
