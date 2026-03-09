"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Nav from "@/components/Nav";
import { api } from "@/lib/api";

function MessagesPageInner() {
  const params = useSearchParams();
  const to = params.get("to");
  const [conversations, setConversations] = useState<any[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState("");

  const loadConversations = async () => {
    const rows = await api.conversations();
    setConversations(rows || []);
    if (!activeId && rows?.length) setActiveId(rows[0].conversation_id);
  };

  const loadMessages = async (id: number) => {
    const rows = await api.conversationMessages(id, 100, 0);
    setMessages(rows || []);
    const lastId = rows?.length ? rows[rows.length - 1].id : 0;
    if (lastId) await api.markConversationRead(id, lastId);
  };

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (activeId) loadMessages(activeId);
  }, [activeId]);

  useEffect(() => {
    (async () => {
      if (to) {
        const d = await api.startChat(to);
        setActiveId(d.conversation_id);
        await loadConversations();
      }
    })();
  }, [to]);

  const send = async () => {
    if (!activeId || !text.trim()) return;
    await api.sendMessage(activeId, text.trim());
    setText("");
    await loadMessages(activeId);
    await loadConversations();
  };

  const removeMsg = async (id: number) => {
    await api.deleteMessage(id);
    if (activeId) await loadMessages(activeId);
  };

  const reportMsg = async (id: number) => {
    await api.reportMessage(id);
  };

  return (
    <div style={{ background: "#090d16", minHeight: "100dvh" }}>
      <Nav />
      <div style={{ maxWidth: 880, margin: "0 auto", padding: "24px 16px 120px" }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 16, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Messages</h1>
        <style>{`@media(min-width:1024px){.msg-grid{grid-template-columns:280px 1fr!important}}`}</style>
        <div className="msg-grid grid gap-4" style={{ gridTemplateColumns: "1fr" }}>
          {/* Conversations sidebar */}
          <div style={{ borderRadius: 16, border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.03)", padding: 16 }}>
            <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Chats</h2>
            <div className="space-y-2">
              {conversations.map((c) => (
                <button
                  key={c.conversation_id}
                  onClick={() => setActiveId(c.conversation_id)}
                  style={{
                    width: "100%", textAlign: "left", borderRadius: 12, padding: 12,
                    border: activeId === c.conversation_id ? "1px solid rgba(139,92,246,0.3)" : "1px solid rgba(255,255,255,0.06)",
                    background: activeId === c.conversation_id ? "rgba(139,92,246,0.08)" : "rgba(255,255,255,0.02)",
                    transition: "all 0.15s",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div style={{ fontSize: 13, fontWeight: 600 }} className="truncate">{c.with?.display_name || c.with?.username}</div>
                    {!!c.unread_count && <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 999, background: "rgba(139,92,246,0.8)", color: "white", fontWeight: 600 }}>{c.unread_count}</span>}
                  </div>
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,0.45)", marginTop: 4 }} className="truncate">{c.last_message || "Start conversation"}</div>
                </button>
              ))}
              {conversations.length === 0 && (
                <p style={{ fontSize: 13, color: "rgba(255,255,255,0.35)", padding: 8 }}>No conversations yet</p>
              )}
            </div>
          </div>

          {/* Conversation panel */}
          <div style={{ borderRadius: 16, border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.03)", padding: 16, display: "flex", flexDirection: "column", minHeight: 420 }}>
            <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Conversation</h2>
            <div style={{ flex: 1, overflowY: "auto", paddingRight: 4 }} className="space-y-2">
              {messages.map((m) => (
                <div key={m.id} style={{ borderRadius: 12, border: "1px solid rgba(255,255,255,0.06)", background: "rgba(255,255,255,0.02)", padding: "8px 12px", fontSize: 14 }}>
                  <div>{m.body}</div>
                  <div style={{ marginTop: 4, display: "flex", gap: 8, fontSize: 11, color: "rgba(255,255,255,0.35)" }}>
                    <button onClick={() => removeMsg(m.id)} style={{ cursor: "pointer" }}>Delete</button>
                    <button onClick={() => reportMsg(m.id)} style={{ cursor: "pointer" }}>Report</button>
                  </div>
                </div>
              ))}
              {messages.length === 0 && (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", minHeight: 200 }}>
                  <p style={{ fontSize: 13, color: "rgba(255,255,255,0.3)" }}>No messages yet</p>
                </div>
              )}
            </div>
            <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && send()}
                placeholder="Type a message..."
                style={{ flex: 1, borderRadius: 12, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", padding: "10px 14px", fontSize: 14, color: "white", outline: "none" }}
              />
              <button
                onClick={send}
                style={{ padding: "10px 20px", borderRadius: 12, background: "rgba(139,92,246,0.8)", color: "white", fontSize: 14, fontWeight: 600, border: "none", cursor: "pointer" }}
              >
                Send
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<div style={{ background: "#090d16", minHeight: "100dvh" }} />}>
      <MessagesPageInner />
    </Suspense>
  );
}
