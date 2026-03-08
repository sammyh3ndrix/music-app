import type { Metadata, Viewport } from "next";
import "./globals.css";
import ToastHost from "@/components/ToastHost";
import MiniPlayerMount from "@/components/MiniPlayerMount";
import SoundCloudPlayer from "@/components/SoundCloudPlayer";
import SpotifyPlayer from "@/components/SpotifyPlayer";
import InterfaceBootstrap from "@/components/InterfaceBootstrap";
import ServiceWorkerRegistrar from "@/components/ServiceWorkerRegistrar";
import GoogleOAuthWrapper from "@/components/GoogleOAuthWrapper";

export const metadata: Metadata = {
  title: "Music Platform",
  description: "Discover, analyze, and explore music like never before.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "MusicApp",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#7c3aed",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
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
      <body className="antialiased">
        <GoogleOAuthWrapper>
          <InterfaceBootstrap />
          <ServiceWorkerRegistrar />
          {children}
          <ToastHost />
          <MiniPlayerMount />
          <SoundCloudPlayer />
          <SpotifyPlayer />
        </GoogleOAuthWrapper>
      </body>
    </html>
  );
}
