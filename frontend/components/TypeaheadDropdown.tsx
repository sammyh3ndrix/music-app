"use client";

import React from "react";
import { useRouter } from "next/navigation";

export type TypeaheadItem = {
  kind: "text" | "track" | "profile";
  label: string;
  sub?: string;
  image?: string;
  query: string;
  score: number;
  profileId?: string;
};

interface TypeaheadDropdownProps {
  items: TypeaheadItem[];
  query: string;
  onSelect: (item: TypeaheadItem) => void;
  onSearchAll: (query: string) => void;
}

const TypeaheadDropdown = React.memo(function TypeaheadDropdown({
  items,
  query,
  onSelect,
  onSearchAll,
}: TypeaheadDropdownProps) {
  const router = useRouter();

  return (
    <div
      className="mt-2 rounded-xl overflow-hidden animate-fade-up"
      style={{
        background: "rgba(16,14,28,0.97)",
        border: "1px solid rgba(168,85,247,0.24)",
      }}
    >
      {items.map((item, i) => (
        <button
          key={`${item.kind}-${item.label}-${i}`}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onSelect(item)}
          className="w-full text-left px-4 transition-all hover:bg-white/5 flex items-center gap-3"
          style={{
            color: "rgba(255,255,255,0.9)",
            borderTop: i ? "1px solid rgba(255,255,255,0.05)" : "none",
            paddingTop: item.kind === "profile" ? 20 : 10,
            paddingBottom: item.kind === "profile" ? 20 : 10,
          }}
        >
          {item.kind !== "text" ? (
            item.image ? (
              <img
                src={item.image}
                alt=""
                className={`${item.kind === "profile" ? "w-[72px] h-[72px] rounded-xl" : "w-9 h-9 rounded-md"} object-cover shrink-0`}
                loading="lazy"
              />
            ) : (
              <div
                className={`${item.kind === "profile" ? "w-[72px] h-[72px] rounded-xl" : "w-9 h-9 rounded-md"} shrink-0 flex items-center justify-center`}
                style={{ background: "rgba(255,255,255,0.08)" }}
              >
                <span
                  style={{
                    fontSize: item.kind === "profile" ? 14 : 11,
                    color: "rgba(255,255,255,0.6)",
                  }}
                >
                  {item.kind === "track" ? "?" : "@"}
                </span>
              </div>
            )
          ) : (
            <div
              className="w-9 h-9 rounded-md shrink-0 flex items-center justify-center"
              style={{ background: "rgba(168,85,247,0.12)" }}
            >
              <span style={{ fontSize: 11, color: "rgba(168,85,247,0.9)" }}>
                ?
              </span>
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`${item.kind === "profile" ? "text-[20px]" : "text-[14px]"} font-semibold truncate`}
              >
                {item.label}
              </div>
              {item.kind === "profile" && (
                <span
                  className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold"
                  style={{
                    background: "rgba(168,85,247,0.18)",
                    color: "#d8b4fe",
                    border: "1px solid rgba(168,85,247,0.35)",
                  }}
                >
                  Open Profile
                </span>
              )}
            </div>
            <div
              className={`${item.kind === "profile" ? "text-[14px]" : "text-[12px]"} truncate`}
              style={{
                color:
                  item.kind === "profile"
                    ? "rgba(255,255,255,0.75)"
                    : "rgba(255,255,255,0.55)",
              }}
            >
              {item.kind === "text"
                ? "Quick search"
                : item.kind === "track"
                  ? "Track match"
                  : "Profile match"}
              {item.sub ? ` • ${item.sub}` : ""}
            </div>
          </div>
        </button>
      ))}

      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onSearchAll(query.trim())}
        className="w-full text-left px-4 py-3.5 text-[14px] font-bold transition-all hover:bg-white/5"
        style={{
          color: "#c084fc",
          borderTop: "1px solid rgba(255,255,255,0.08)",
          background: "rgba(168,85,247,0.08)",
        }}
      >
        See everything for &ldquo;{query.trim()}&rdquo;
      </button>
    </div>
  );
});

export default TypeaheadDropdown;
