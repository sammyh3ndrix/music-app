"use client";

import { useEffect, useState } from "react";

type Toast = { id: number; message: string };

export default function ToastHost() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    const onError = (e: Event) => {
      const ce = e as CustomEvent;
      const message = ce.detail?.message || "Something went wrong";
      const id = Date.now() + Math.random();
      setToasts((t) => [...t, { id, message }].slice(-3));
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
    };
    window.addEventListener("app:error", onError as EventListener);
    return () => window.removeEventListener("app:error", onError as EventListener);
  }, []);

  return (
    <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 w-80 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="rounded-xl px-4 py-3 text-sm shadow-lg animate-fade-up"
          style={{
            background: "rgba(20,20,28,0.96)",
            border: "1px solid rgba(239,68,68,0.28)",
            color: "#fca5a5",
            backdropFilter: "blur(10px)",
          }}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}
