import fs from "fs";
import path from "path";
import type { NextConfig } from "next";

// Uploaded brand images (public/brand/*.png) are listed once, at build time, so that
// components can choose between an uploaded image and its SVG fallback without touching
// the file system at request time (public/ is not readable inside a serverless function).
const brandDir = path.join(process.cwd(), "public", "brand");
const brandFiles = fs.existsSync(brandDir)
  ? fs
      .readdirSync(brandDir)
      .filter((f) => f.endsWith(".png"))
      .map((f) => f.slice(0, -4))
  : [];

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_BRAND_FILES: brandFiles.join(","),
    // Inlined at build time so client components see the same adapter mode as the server.
    // Default real (live GitHub rooms on the devnet pm-AMM); ADAPTER_MODE=fake opts out.
    ADAPTER_MODE: process.env.ADAPTER_MODE === "fake" ? "fake" : "real",
  },
  // @anchor-lang/core's browser build still references Node's fs (and friends) for IDL
  // workspace loading, which Velmar never calls. Stub them out of client bundles.
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve = config.resolve ?? {};
      config.resolve.fallback = { ...(config.resolve.fallback ?? {}), fs: false, path: false, os: false };
    }
    return config;
  },
};

export default nextConfig;
