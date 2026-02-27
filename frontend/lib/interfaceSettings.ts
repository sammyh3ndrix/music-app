export type InterfaceSettings = {
  density: "compact" | "default" | "spacious";
  trackSpacing: number; // 0.8 - 1.4
  panelGap: number; // 0.75 - 1.5
  fontScale: number; // 0.75 - 1.25
  uiZoom: number; // 0.8 - 1.25
  theme: "dark" | "pure-black" | "soft-dark" | "light";
  accent: "purple";
  performanceMode: boolean;
};

export const defaultInterfaceSettings: InterfaceSettings = {
  density: "default",
  trackSpacing: 1,
  panelGap: 1,
  fontScale: 1,
  uiZoom: 1,
  theme: "dark",
  accent: "purple",
  performanceMode: false,
};

export function applyInterfaceSettings(s: Partial<InterfaceSettings>) {
  if (typeof window === "undefined") return;
  const settings = { ...defaultInterfaceSettings, ...s };
  const root = document.documentElement;

  root.setAttribute("data-theme", settings.theme);
  root.setAttribute("data-accent", settings.accent);

  const densityScale = settings.density === "compact" ? 0.9 : settings.density === "spacious" ? 1.12 : 1;
  root.style.setProperty("--density-scale", String(densityScale));
  root.style.setProperty("--track-spacing", String(settings.trackSpacing));
  root.style.setProperty("--panel-gap-scale", String(settings.panelGap));
  root.style.setProperty("--font-scale", String(settings.fontScale));
  root.style.setProperty("--ui-zoom", String(settings.uiZoom));

  if (settings.performanceMode) root.classList.add("perf-mode");
  else root.classList.remove("perf-mode");

  localStorage.setItem("interface_settings", JSON.stringify(settings));
}

export function loadInterfaceSettings(): InterfaceSettings {
  if (typeof window === "undefined") return defaultInterfaceSettings;
  try {
    const raw = localStorage.getItem("interface_settings");
    if (!raw) return defaultInterfaceSettings;
    return { ...defaultInterfaceSettings, ...JSON.parse(raw) };
  } catch {
    return defaultInterfaceSettings;
  }
}
