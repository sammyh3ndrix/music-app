import type { Metadata } from "next";
import "./globals.css";
import ToastHost from "@/components/ToastHost";
import dynamic from "next/dynamic";
const MiniPlayerMount = dynamic(() => import("@/components/MiniPlayerMount"), { ssr: false });
import InterfaceBootstrap from "@/components/InterfaceBootstrap";

export const metadata: Metadata = {
  title: "Music Platform",
  description: "Discover, analyze, and explore music like never before.",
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
        <InterfaceBootstrap />
        {children}
        <ToastHost />
        <MiniPlayerMount />
      </body>
    </html>
  );
}
