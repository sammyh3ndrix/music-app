"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

type Status = "idle" | "loading" | "connected" | "error";

export default function AppleMusicConnect({
  onConnected,
  isConnected: externalConnected,
}: {
  onConnected?: () => void;
  isConnected?: boolean;
}) {
  const [status, setStatus] = useState<Status>(externalConnected ? "connected" : "idle");
  const [error, setError] = useState<string | null>(null);
  const sdkLoaded = useRef(false);

  useEffect(() => {
    if (externalConnected) setStatus("connected");
  }, [externalConnected]);

  const loadMusicKitSDK = (): Promise<void> => {
    if (sdkLoaded.current || (window as any).MusicKit) {
      sdkLoaded.current = true;
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://js-cdn.music.apple.com/musickit/v3/musickit.js";
      script.async = true;
      script.onload = () => {
        sdkLoaded.current = true;
        resolve();
      };
      script.onerror = () => reject(new Error("Failed to load MusicKit JS"));
      document.head.appendChild(script);
    });
  };

  const handleConnect = async () => {
    setStatus("loading");
    setError(null);
    try {
      await loadMusicKitSDK();

      const { developer_token } = await api.appleMusicDevToken();
      if (!developer_token) throw new Error("No developer token returned");

      const MusicKit = (window as any).MusicKit;
      await MusicKit.configure({
        developerToken: developer_token,
        app: { name: "Music App", build: "1.0.0" },
      });

      const music = MusicKit.getInstance();
      const userToken: string = await music.authorize();
      if (!userToken) throw new Error("Authorization cancelled");

      await api.appleMusicConnectWithUserToken(userToken);
      setStatus("connected");
      onConnected?.();
    } catch (e: any) {
      const msg = e?.message || "Connection failed";
      setError(msg);
      setStatus("error");
    }
  };

  if (status === "connected") {
    return (
      <button
        disabled
        className="text-xs px-3 py-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/15 text-emerald-200 cursor-default"
      >
        Connected
      </button>
    );
  }

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        onClick={handleConnect}
        disabled={status === "loading"}
        className="text-xs px-3 py-1.5 rounded-lg border border-white/15 bg-white/10 hover:bg-white/15 disabled:opacity-60"
      >
        {status === "loading" ? "Connecting..." : "Connect"}
      </button>
      {error && <p className="text-[10px] text-rose-300 max-w-[200px] truncate">{error}</p>}
    </div>
  );
}
