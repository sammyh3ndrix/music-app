import Link from "next/link";
import Nav from "@/components/Nav";

export default function NotFound() {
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
        <p
          style={{
            fontSize: "8rem",
            fontWeight: 800,
            lineHeight: 1,
            background: "linear-gradient(135deg, var(--accent-primary, #8b5cf6) 0%, #a78bfa 50%, #7c3aed 100%)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            marginBottom: "8px",
          }}
        >
          404
        </p>
        <h1
          style={{
            fontSize: "1.5rem",
            fontWeight: 700,
            marginBottom: "8px",
            color: "var(--text-primary, #f9fafb)",
          }}
        >
          Page not found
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
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>
        <Link
          href="/"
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
            textDecoration: "none",
            transition: "opacity 0.2s",
          }}
        >
          ← Go home
        </Link>
      </div>
    </>
  );
}
