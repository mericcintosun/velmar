import { ImageResponse } from "next/og";

export const alt = "Velmar: a prediction room for your GitHub milestone";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Colors from IDENTITY.md (D20 clayblock): ground, deep, ink, accent, on-accent.
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#a8432f",
          color: "#fff4e6",
          padding: 72,
          fontFamily: "Georgia, serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div style={{ display: "flex", width: 72, height: 72, background: "#84311f", borderRadius: 6, position: "relative" }}>
            <div style={{ position: "absolute", left: 18, top: 10, width: 6, height: 52, background: "#fff4e6" }} />
            <div style={{ position: "absolute", left: 24, top: 12, width: 30, height: 12, background: "#ffd98a" }} />
            <div style={{ position: "absolute", left: 24, top: 24, width: 30, height: 12, background: "#fff4e6" }} />
          </div>
          <div style={{ fontSize: 56, fontWeight: 700 }}>Velmar</div>
        </div>
        <div style={{ display: "flex", fontSize: 64, lineHeight: 1.1, maxWidth: 980 }}>
          Will the milestone ship on time? Ask the team&apos;s money, not the standup.
        </div>
        <div style={{ display: "flex", gap: 16, fontSize: 28 }}>
          <div style={{ display: "flex", background: "#ffd98a", color: "#141414", padding: "10px 18px", borderRadius: 6 }}>
            Burndown model vs team price
          </div>
          <div style={{ display: "flex", background: "#84311f", padding: "10px 18px", borderRadius: 6 }}>pm-AMM on Solana</div>
        </div>
      </div>
    ),
    size
  );
}
