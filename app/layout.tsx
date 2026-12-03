import type { Metadata } from "next";
import { Figtree, Playfair_Display } from "next/font/google";
import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { FEATURED_ROOM_ID } from "@/lib/data";
import "./globals.css";

const display = Playfair_Display({ subsets: ["latin"], display: "swap", variable: "--font-playfair" });
const body = Figtree({ subsets: ["latin"], display: "swap", variable: "--font-figtree" });

export const metadata: Metadata = {
  title: "Velmar: will the milestone ship on time?",
  description:
    "A prediction room for your GitHub milestone. Priced from a burndown model, corrected by the team's own trades on a pm-AMM market, settled on Solana the moment the milestone closes.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body className="min-h-screen antialiased">
        <header className="sticky top-0 z-40 border-b border-line bg-background">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
            <Link href="/" className="flex items-center gap-2 font-display text-xl font-semibold">
              <BrandMark />
              Velmar
            </Link>
            <nav className="flex items-center gap-1 text-sm sm:gap-4" aria-label="Main">
              <Link href="/forecast" className="rounded-md px-2 py-1 underline-offset-4 hover:underline">
                Rooms
              </Link>
              <Link href="/how" className="rounded-md px-2 py-1 underline-offset-4 hover:underline">
                Method
              </Link>
              <Button asChild size="sm">
                <Link href={`/forecast?example=${FEATURED_ROOM_ID}`}>Open the example room</Link>
              </Button>
            </nav>
          </div>
        </header>
        <main>{children}</main>
        <footer className="border-t border-line bg-deep">
          <div className="mx-auto max-w-6xl px-5 py-8 text-sm leading-relaxed">
            <p className="max-w-[68ch]">
              Velmar runs on Solana devnet with mUSDC play money. Built for the Solana Foundation Perps and Prediction Markets
              hackathon, December 2026. Pricing by the $PREDICT pm-AMM, reads through Helius when a key is set.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
