import type { Metadata } from "next";
import { Archivo, IBM_Plex_Mono } from "next/font/google";
import { Providers } from "@/components/providers";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { isFixtureMode } from "@/lib/coingecko";
import { demoMeta } from "@/lib/fixtures";
import "./globals.css";

const archivo = Archivo({
  subsets: ["latin"],
  variable: "--font-archivo",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  variable: "--font-plex-mono",
  display: "swap",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: {
    default: "ExitValue — the treasury cockpit for what you can actually exit",
    template: "%s · ExitValue",
  },
  description:
    "Marked value is a rumor. ExitValue computes liquidity-adjusted realizable value, stress runway, VaR, and a signed risk memo for Solana treasuries.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  openGraph: {
    title: "ExitValue — marked value vs exit value",
    description:
      "Your treasury screen says $12.4M. The market says you can exit $1.1M today. ExitValue shows both.",
    type: "website",
  },
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const mode = isFixtureMode() ? "fixture" : "live";
  return (
    <html lang="en" className={`${archivo.variable} ${plexMono.variable}`}>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded focus:bg-orange focus:px-3 focus:py-2 focus:font-mono focus:text-xs focus:text-bg"
        >
          Skip to content
        </a>
        <Providers>
          <div className="flex min-h-dvh flex-col">
            <SiteHeader mode={mode} generatedAt={demoMeta.generatedAt} />
            <main id="main" className="flex-1">
              {children}
            </main>
            <SiteFooter />
          </div>
        </Providers>
      </body>
    </html>
  );
}
