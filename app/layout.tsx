import type { Metadata } from "next";
import { Figtree, Playfair_Display } from "next/font/google";
import Link from "next/link";
import { AddressChip } from "@/components/address-chip";
import { BrandMark } from "@/components/brand-mark";
import { MainNav } from "@/components/main-nav";
import { getAdapter } from "@/lib/adapter";
import { DEVNET_GENESIS_HASH, MUSDC_MINT, PM_AMM_PROGRAM_ID } from "@/lib/config";
import { FEATURED_ROOM_ID } from "@/lib/data";
import { LIVE_MARKET_LABEL, SIMULATED_MARKET_LABEL } from "@/lib/market-core";
import "./globals.css";

const display = Playfair_Display({ subsets: ["latin"], display: "swap", variable: "--font-playfair" });
const body = Figtree({ subsets: ["latin"], display: "swap", variable: "--font-figtree" });

const DESCRIPTION =
  "Standups say on track until the last week. Velmar prices your GitHub milestone from its burndown and your team's trades on a Solana pm-AMM.";

export const metadata: Metadata = {
  metadataBase: new URL("https://velmar.vercel.app"),
  title: { default: "Velmar: will it ship on time?", template: "%s | Velmar" },
  description: DESCRIPTION,
  openGraph: { title: "Velmar: will it ship on time?", description: DESCRIPTION, siteName: "Velmar", type: "website" },
  twitter: { card: "summary_large_image", title: "Velmar: will it ship on time?", description: DESCRIPTION },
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
            <section aria-labelledby="footer-security" className="mt-6 max-w-[68ch] space-y-2 border-t border-line pt-6">
              <h2 id="footer-security" className="text-2xl font-semibold">
                About and security
              </h2>
              <p>
                Network: Solana devnet, genesis hash <span className="break-all">{DEVNET_GENESIS_HASH}</span>. Every RPC URL is checked to be
                devnet; nothing here touches mainnet.
              </p>
              <p>
                <AddressChip address={PM_AMM_PROGRAM_ID} label="pm-AMM program:" />
              </p>
              <p>
                <AddressChip address={MUSDC_MINT} label="mUSDC mint (devnet play money):" />
              </p>
              <p>
                No browser wallet extension is ever asked to connect or sign. Live rooms sign with a burner key kept in this browser. Opening a
                market and every trade ask for an in-app Confirm first, a claim is its own labeled button, and only the market creator&apos;s
                tab settles, by itself, once the market has ended. No token approval or delegate is requested.
              </p>
              <p>
                Source:{" "}
                <a
                  className="inline-flex min-h-11 items-center underline underline-offset-4"
                  href="https://github.com/mericcintosun/velmar"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  github.com/mericcintosun/velmar
                </a>
              </p>
            </section>
          </div>
        </footer>
      </body>
    </html>
  );
}
