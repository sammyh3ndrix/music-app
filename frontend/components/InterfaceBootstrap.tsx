"use client";

import { useEffect } from "react";
import { applyInterfaceSettings, loadInterfaceSettings } from "@/lib/interfaceSettings";

export default function InterfaceBootstrap() {
  useEffect(() => {
    applyInterfaceSettings(loadInterfaceSettings());
  }, []);
  return null;
}
