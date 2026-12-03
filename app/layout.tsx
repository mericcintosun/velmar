import type { Metadata } from "next";
import { Figtree, Playfair_Display } from "next/font/google";
import Link from "next/link";
import { AddressChip } from "@/components/address-chip";
import { BrandMark } from "@/components/brand-mark";
import { MainNav } from "@/components/main-nav";
import { Disclosure } from "@/components/ui/disclosure";
import { getAdapter } from "@/lib/adapter";
import { DEVNET_GENESIS_HASH, MUSDC_MINT, PM_AMM_PROGRAM_ID } from "@/lib/config";
import { FEATURED_ROOM_ID } from "@/lib/data";
import { LIVE_MARKET_LABEL, SIMULATED_MARKET_LABEL } from "@/lib/market-core";
import "./globals.css";

const display = Playfair_Display({ subsets: ["latin"], display: "swap", variable: "--font-playfair" });
const body = Figtree({ subsets: ["latin"], display: "swap", variable: "--font-figtree" });

const DESCRIPTION =
  "Standups say on track until the last week. Velmar prices your GitHub milestone from its burndown and your team's trades on a Solana pm-AMM.";

const REPO_URL = "https://github.com/mericcintosun/velmar";
const HACKATHON_URL = "https://hackathons.solana.com/hackathons/perps-and-prediction-markets";
const footerLink = "inline-flex min-h-11 items-center underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** One sentence naming what every room in this deployment runs on. */
const modeSentence =
  getAdapter().mode === "real"
    ? `Rooms opened from a public GitHub milestone trade on the ${LIVE_MARKET_LABEL}, signed by a burner wallet in your browser. The listed example rooms replay recorded sample history in your tab.`
    : `This build runs every room in your tab: ${SIMULATED_MARKET_LABEL}`;

export const metadata: Metadata = {
  metadataBase: new URL("https://velmar-seven.vercel.app"),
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
          <div className="mx-auto flex min-h-16 max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-2">
            <Link href="/" className="flex items-center gap-2 font-display text-xl font-semibold">
              <BrandMark />
              Velmar
            </Link>
            <MainNav ctaHref={`/forecast?example=${FEATURED_ROOM_ID}`} />
          </div>
        </header>
        <main>{children}</main>
        <footer className="border-t border-line bg-deep">
          <div className="mx-auto max-w-5xl space-y-3 px-5 py-6 text-sm leading-relaxed">
            <p className="max-w-[68ch]">{modeSentence}</p>
            <nav aria-label="Footer" className="flex flex-wrap gap-x-5">
              <a className={footerLink} href={REPO_URL} target="_blank" rel="noopener noreferrer">
                Source on GitHub
              </a>
              <a className={footerLink} href={HACKATHON_URL} target="_blank" rel="noopener noreferrer">
                Perps and Prediction Markets hackathon
              </a>
              <Link className={footerLink} href="/how">
                Method
              </Link>
            </nav>
            <Disclosure summary="About and security" className="max-w-[68ch]">
              <p>
                Velmar runs on Solana devnet with mUSDC play money and the $PREDICT pm-AMM. Built for the Solana Foundation Perps and
                Prediction Markets hackathon, December 2026. Devnet reads go through Helius when a key is set.
              </p>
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
                <a className={footerLink} href={REPO_URL} target="_blank" rel="noopener noreferrer">
                  github.com/mericcintosun/velmar
                </a>
              </p>
            </Disclosure>
          </div>
        </footer>
      </body>
    </html>
  );
}
