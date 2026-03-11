import type { Metadata, Viewport } from "next";
import "./globals.css";
import ToastHost from "@/components/ToastHost";
import MiniPlayerMount from "@/components/MiniPlayerMount";
import SoundCloudPlayer from "@/components/SoundCloudPlayer";
import SpotifyPlayer from "@/components/SpotifyPlayer";
import InterfaceBootstrap from "@/components/InterfaceBootstrap";
import ServiceWorkerRegistrar from "@/components/ServiceWorkerRegistrar";
import GoogleOAuthWrapper from "@/components/GoogleOAuthWrapper";
import DemoLeadModal from "@/components/DemoLeadModal";
import DemoWalkthrough from "@/components/DemoWalkthrough";

export const metadata: Metadata = {
  title: "Music Platform — AI-Powered Music Intelligence",
  description: "Discover, compare, and analyze music with AI. Upload tracks, explore sound lineage, and find your next favorite artist.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "MusicApp",
  },
  openGraph: {
    title: "Music Platform — AI-Powered Music Intelligence",
    description: "Discover, compare, and analyze music with AI.",
    url: "https://testmusicapp.org",
    siteName: "Music Platform",
    type: "website",
    images: [{ url: "/og-image.png", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Music Platform — AI-Powered Music Intelligence",
    description: "Discover, compare, and analyze music with AI.",
    images: ["/og-image.png"],
  },
  icons: {
    icon: [
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#7c3aed",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" style={{ background: "#0b0f19", color: "#f9fafb" }}>
      <head>
        <link rel="preconnect" href="https://i.scdn.co" />
        <link rel="preconnect" href="https://www.googleapis.com" />
        <link rel="preconnect" href="https://www.youtube.com" />
        <link rel="dns-prefetch" href="https://i.scdn.co" />
        <link rel="dns-prefetch" href="https://www.googleapis.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased" style={{ background: "#0b0f19", color: "#f9fafb" }}>
        {/* CSS recovery: if stylesheets fail to load, this restores core visuals */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                function checkCSS() {
                  var sheets = document.styleSheets;
                  var hasRules = false;
                  for (var i = 0; i < sheets.length; i++) {
                    try { if (sheets[i].cssRules && sheets[i].cssRules.length > 10) { hasRules = true; break; } } catch(e) {}
                  }
                  if (!hasRules) {
                    var s = document.createElement('style');
                    s.id = 'css-recovery';
                    s.textContent = ':root{--bg-primary:#0b0f19;--bg-surface:#111827;--text-primary:#f9fafb;--text-secondary:#cbd5e1;--accent-primary:#8b5cf6;--accent:#8b5cf6;--bg:#0b0f19;--fg:#f9fafb;--card-bg:rgba(17,24,39,0.88);--card-border:rgba(148,163,184,0.22);--text-dim:rgba(203,213,225,0.62);--text-mid:#cbd5e1}body{background:#0b0f19!important;color:#f9fafb!important;font-family:Inter,system-ui,sans-serif}a{color:#8b5cf6}';
                    document.head.appendChild(s);
                  } else {
                    var old = document.getElementById('css-recovery');
                    if (old) old.remove();
                  }
                }
                checkCSS();
                if (typeof MutationObserver !== 'undefined') {
                  new MutationObserver(checkCSS).observe(document.head, { childList: true, subtree: true });
                }
              })();
            `,
          }}
        />
        <GoogleOAuthWrapper>
          <InterfaceBootstrap />
          <ServiceWorkerRegistrar />
          {children}
          <DemoLeadModal />
          <DemoWalkthrough />
          <ToastHost />
          <MiniPlayerMount />
          <SoundCloudPlayer />
          <SpotifyPlayer />
        </GoogleOAuthWrapper>
      </body>
    </html>
  );
}
