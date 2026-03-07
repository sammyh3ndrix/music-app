"use client";

import { useEffect, useState, useRef } from "react";
import { api } from "@/lib/api";
import { useRouter } from "next/navigation";

interface Notification {
  id: number;
  type: string;
  title: string;
  message: string;
  link: string | null;
  read: boolean;
  created_at: number;
}

const TYPE_COLORS: Record<string, string> = {
  info: "#3b82f6",
  success: "#22c55e",
  warning: "#f59e0b",
  recommendation: "#a855f7",
  social: "#ec4899",
};

function timeAgo(ts: number): string {
  const diff = Date.now() / 1000 - ts;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export default function NotificationBell() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const fetchUnread = async () => {
    try {
      const data = await api.getUnreadCount();
      setUnreadCount(data?.count ?? 0);
    } catch {}
  };

  const fetchNotifications = async () => {
    try {
      const data = await api.getNotifications(30);
      setNotifications(data || []);
    } catch {}
  };

  // Poll unread count every 30s
  useEffect(() => {
    if (!api.getToken()) return;
    fetchUnread();
    const interval = setInterval(fetchUnread, 30_000);
    return () => clearInterval(interval);
  }, []);

  // Load full list when opening
  useEffect(() => {
    if (open) {
      fetchNotifications();
      fetchUnread();
    }
  }, [open]);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const markRead = async (id: number) => {
    await api.markNotificationRead(id).catch(() => {});
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    setUnreadCount(prev => Math.max(0, prev - 1));
  };

  const markAllRead = async () => {
    await api.markAllNotificationsRead().catch(() => {});
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    setUnreadCount(0);
  };

  const handleClick = (n: Notification) => {
    if (!n.read) markRead(n.id);
    if (n.link) {
      setOpen(false);
      router.push(n.link);
    }
  };

  const deleteNotif = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    await api.deleteNotification(id).catch(() => {});
    setNotifications(prev => prev.filter(n => n.id !== id));
    fetchUnread();
  };

  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  if (!mounted || !api.getToken()) return null;

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={() => setOpen(!open)}
        className="relative w-8 h-8 flex items-center justify-center rounded-lg transition hover:bg-white/10"
        aria-label="Notifications"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 flex items-center justify-center rounded-full text-[9px] font-black px-1"
            style={{ background: "#ef4444", color: "white" }}>
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 max-h-[420px] rounded-xl overflow-hidden z-[100]"
          style={{ background: "rgba(18,18,22,0.98)", border: "1px solid var(--card-border)", boxShadow: "0 12px 40px rgba(0,0,0,0.6)" }}>

          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: "1px solid var(--card-border)" }}>
            <h3 className="text-sm font-bold">Notifications</h3>
            {unreadCount > 0 && (
              <button onClick={markAllRead} className="text-[10px] font-medium transition hover:text-white" style={{ color: "var(--accent)" }}>
                Mark all read
              </button>
            )}
          </div>

          {/* List */}
          <div className="overflow-y-auto max-h-[360px]">
            {notifications.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-xs" style={{ color: "var(--text-dim)" }}>No notifications yet</p>
              </div>
            ) : (
              notifications.map(n => (
                <div
                  key={n.id}
                  onClick={() => handleClick(n)}
                  className="flex items-start gap-3 px-4 py-3 transition-colors cursor-pointer"
                  style={{
                    background: n.read ? "transparent" : "rgba(168,85,247,0.04)",
                    borderBottom: "1px solid rgba(255,255,255,0.04)",
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = "rgba(255,255,255,0.04)")}
                  onMouseLeave={e => (e.currentTarget.style.background = n.read ? "transparent" : "rgba(168,85,247,0.04)")}
                >
                  {/* Dot */}
                  <div className="mt-1.5 shrink-0">
                    <div className="w-2 h-2 rounded-full" style={{ background: n.read ? "rgba(255,255,255,0.1)" : (TYPE_COLORS[n.type] || TYPE_COLORS.info) }} />
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold truncate" style={{ color: n.read ? "var(--text-dim)" : "white" }}>{n.title}</p>
                    {n.message && <p className="text-[10px] mt-0.5 line-clamp-2" style={{ color: "var(--text-dim)" }}>{n.message}</p>}
                    <p className="text-[9px] mt-1" style={{ color: "rgba(255,255,255,0.25)" }}>{timeAgo(n.created_at)}</p>
                  </div>

                  <button onClick={(e) => deleteNotif(e, n.id)} className="text-[10px] mt-1 shrink-0 opacity-0 group-hover:opacity-100 transition hover:text-red-400" style={{ color: "var(--text-dim)" }}>
                    ✕
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
