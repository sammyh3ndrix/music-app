"use client";

import Nav from "@/components/Nav";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <>
      <Nav />
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "var(--bg-primary, #0b0f19)",
          color: "var(--text-primary, #f9fafb)",
          padding: "24px",
          textAlign: "center",
        }}
      >
        <div
          style={{
            width: "64px",
            height: "64px",
            borderRadius: "50%",
            background: "rgba(239, 68, 68, 0.1)",
            border: "1px solid rgba(239, 68, 68, 0.2)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: "24px",
            fontSize: "1.75rem",
          }}
        >
          ⚠
        </div>
        <h1
          style={{
            fontSize: "1.5rem",
            fontWeight: 700,
            marginBottom: "8px",
            color: "var(--text-primary, #f9fafb)",
          }}
        >
          Something went wrong
        </h1>
        <p
          style={{
            fontSize: "0.95rem",
            color: "var(--text-secondary, #cbd5e1)",
            maxWidth: "400px",
            marginBottom: "32px",
            lineHeight: 1.6,
          }}
        >
          An unexpected error occurred. Please try again.
        </p>
        <button
          onClick={() => reset()}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            padding: "12px 28px",
            borderRadius: "12px",
            fontSize: "0.875rem",
            fontWeight: 600,
            background: "var(--accent-primary, #8b5cf6)",
            color: "#fff",
            border: "none",
            cursor: "pointer",
            transition: "opacity 0.2s",
          }}
        >
          Try again
        </button>
      </div>
    </>
  );
}
