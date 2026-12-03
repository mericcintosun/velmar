import type { Metadata } from "next";
import { Figtree, Playfair_Display } from "next/font/google";
import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { MainNav } from "@/components/main-nav";
import { getAdapter } from "@/lib/adapter";
import { FEATURED_ROOM_ID } from "@/lib/data";
import { LIVE_MARKET_LABEL, SIMULATED_MARKET_LABEL } from "@/lib/market-core";
import "./globals.css";

const display = Playfair_Display({ subsets: ["latin"], display: "swap", variable: "--font-playfair" });
const body = Figtree({ subsets: ["latin"], display: "swap", variable: "--font-figtree" });

export const metadata: Metadata = {
  title: { default: "Velmar: will the milestone ship on time?", template: "%s | Velmar" },
  description:
    "A prediction room for your GitHub milestone. Priced from a burndown model, corrected by the team's own trades on a pm-AMM market, settled when the milestone closes.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body className="min-h-screen antialiased">
        <header className="sticky top-0 z-40 border-b border-line bg-background">
          <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-2">
            <Link href="/" className="flex items-center gap-2 font-display text-xl font-semibold">
              <BrandMark />
              Velmar
            </Link>
            <MainNav ctaHref={`/forecast?example=${FEATURED_ROOM_ID}`} />
          </div>
        </header>
        <main>{children}</main>
        <footer className="border-t border-line bg-deep">
          <div className="mx-auto max-w-6xl px-5 py-8 text-sm leading-relaxed">
            <p className="max-w-[68ch]">
              Velmar runs on Solana devnet with mUSDC play money and the $PREDICT pm-AMM.{" "}
              {getAdapter().mode === "real"
                ? `Rooms for a live GitHub milestone: ${LIVE_MARKET_LABEL}, signed by a burner wallet in your browser. Seed rooms: ${SIMULATED_MARKET_LABEL}`
                : `Every room in this build: ${SIMULATED_MARKET_LABEL}`}{" "}
              Built for the Solana Foundation Perps and Prediction Markets hackathon, December 2026. Devnet reads go through Helius when a
              key is set.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
