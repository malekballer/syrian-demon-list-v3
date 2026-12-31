import { site } from '@/lib/share';
import type { Metadata, Viewport } from "next";
import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";
import SiteMotion from "@/components/SiteMotion";
import { LiquidGlassProvider } from "@/components/LiquidGlass";
import { AuthProvider } from "@/lib/use-auth";
import "@/styles/reset.css";
import "@/styles/typography.css";
import "@/styles/main.css";
import "@/styles/pages/list.css";
import "@/styles/pages/leaderboard.css";
import "@/styles/pages/roulette.css";
import "@/styles/pages/submit.css";
import "@/styles/pages/admin.css";
import "@/styles/components/nav.css";
import "@/styles/components/btn.css";
import "@/styles/components/tabs.css";
import "./home-animations.css";
import "@/styles/pages/info-pages.css";
import "@/styles/pages/account.css";
import "@/styles/motion.css";
import "@/styles/liquid-glass.css";

export const metadata: Metadata = {
  metadataBase: site,
  applicationName: "Syrian Demon List",
  title: {
    default: "Syrian Demon List",
    template: "%s",
  },
  description: "The official Syrian Demon List, ranking the hardest Geometry Dash levels completed by Syrian players.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Syrian Demon List",
    statusBarStyle: "black-translucent",
  },
  twitter: { card: "summary" },
  openGraph: {
    siteName: "Syrian Demon List",
    type: "website",
    title: "Syrian Demon List",
    description: "The official Syrian Demon List, ranking the hardest Geometry Dash levels completed by Syrian players.",
    images: [
      {
        url: new URL("/list_icon.png", site).href,
        width: 1080,
        height: 1080,
        alt: "Syrian Demon List",
      },
    ],
  },
  icons: {
    icon: "/list_icon.png",
    shortcut: "/favicon.ico",
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#b9a779",
};

import "@fontsource/marcellus/latin-400.css";
import "@fontsource/readex-pro/arabic-400.css";
import "@fontsource/readex-pro/arabic-500.css";
import "@fontsource/readex-pro/arabic-700.css";
import "@/styles/interface.css";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Lexend+Deca:wght@500;700;800&display=swap" rel="stylesheet" />
      </head>
      <body id="app" className="dark" style={{ display: 'flex', flexDirection: 'column' }}>
        <AuthProvider>
          <SiteMotion>
            <LiquidGlassProvider>
              <Navbar />
              {children}
              <Footer />
            </LiquidGlassProvider>
          </SiteMotion>
        </AuthProvider>
      </body>
    </html>
  );
}
