"use client";

import dynamic from "next/dynamic";

const MiniPlayer = dynamic(() => import("@/components/MiniPlayer"), { ssr: false });

export default function MiniPlayerMount() {
  return <MiniPlayer />;
}
