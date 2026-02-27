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
    <div className="min-h-screen noise" style={{ background: "#090d16" }}>
      <Nav />
      <div className="max-w-6xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <h2 className="font-semibold mb-3">Chats</h2>
          <div className="space-y-2">
            {conversations.map((c) => (
              <button key={c.conversation_id} onClick={() => setActiveId(c.conversation_id)} className="w-full text-left rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold truncate">{c.with?.display_name || c.with?.username}</div>
                  {!!c.unread_count && <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-600">{c.unread_count}</span>}
                </div>
                <div className="text-xs text-white/60 truncate">{c.last_message || "Start conversation"}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-white/10 bg-white/5 p-4 flex flex-col min-h-[520px]">
          <h2 className="font-semibold mb-3">Conversation</h2>
          <div className="flex-1 overflow-auto space-y-2 pr-2">
            {messages.map((m) => (
              <div key={m.id} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm">
                <div>{m.body}</div>
                <div className="mt-1 flex gap-2 text-[11px] text-white/50">
                  <button onClick={() => removeMsg(m.id)}>Delete</button>
                  <button onClick={() => reportMsg(m.id)}>Report</button>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3 py-2" placeholder="Type a message..." />
            <button onClick={send} className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-sm font-semibold">Send</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" style={{ background: "#090d16" }} />}>
      <MessagesPageInner />
    </Suspense>
  );
}
