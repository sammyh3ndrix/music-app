"use client";

const shimmerKeyframes = `
@keyframes skeleton-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
`;

const shimmerStyle: React.CSSProperties = {
  background: "linear-gradient(90deg, var(--bg-surface) 25%, rgba(255,255,255,0.06) 50%, var(--bg-surface) 75%)",
  backgroundSize: "200% 100%",
  animation: "skeleton-shimmer 1.8s ease-in-out infinite",
};

function ShimmerBlock({ style }: { style?: React.CSSProperties }) {
  return <div style={{ ...shimmerStyle, ...style }} />;
}

export function CardSkeleton() {
  return (
    <div>
      <ShimmerBlock style={{ width: "100%", aspectRatio: "1", borderRadius: 14, marginBottom: 8 }} />
      <ShimmerBlock style={{ height: 12, width: "70%", borderRadius: 6, marginBottom: 6 }} />
      <ShimmerBlock style={{ height: 10, width: "50%", borderRadius: 5 }} />
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 24, padding: "32px 0" }}>
      <ShimmerBlock style={{ width: 96, height: 96, borderRadius: "50%", flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <ShimmerBlock style={{ height: 24, width: 180, borderRadius: 8, marginBottom: 8 }} />
        <ShimmerBlock style={{ height: 14, width: 120, borderRadius: 6, marginBottom: 16 }} />
        <div style={{ display: "flex", gap: 24 }}>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ textAlign: "center" }}>
              <ShimmerBlock style={{ height: 22, width: 48, borderRadius: 6, marginBottom: 4 }} />
              <ShimmerBlock style={{ height: 10, width: 56, borderRadius: 5 }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 0" }}>
          <ShimmerBlock style={{ width: 22, height: 14, borderRadius: 4, flexShrink: 0 }} />
          <ShimmerBlock style={{ width: 40, height: 40, borderRadius: 8, flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <ShimmerBlock style={{ height: 14, width: "60%", borderRadius: 6, marginBottom: 4 }} />
            <ShimmerBlock style={{ height: 10, width: "40%", borderRadius: 5 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SkeletonStyles() {
  return <style dangerouslySetInnerHTML={{ __html: shimmerKeyframes }} />;
}
