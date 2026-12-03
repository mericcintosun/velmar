# IDENTITY (contract; every later phase obeys this file)

DIRECTION: D20 clayblock
GROUND: #a8432f terracotta-block
SURFACE: #963a28
DEEP: #84311f
LINE: #c96a55
INK: #fff4e6
ACCENT: #ffd98a cream-yellow
ON_ACCENT: #141414
SECOND: none
OK: #c8f0c0
WARN: #ffd98a
BAD: #ffd0c4
FONT_DISPLAY: F18 Playfair Display (next/font/google: Playfair_Display)
FONT_BODY: Figtree (next/font/google: Figtree)
FONT_MONO: none
STRUCTURE: S2 landing-workspace
ARCHETYPE: L5 bands
MOTION: M3 scale, prefix velmar-
KIT: K5 dataviz
RADIUS: soft
HEADER: solid ground, border-b in LINE, sticky
LOGO_POLICY: brand-mark

## Why

The farm assigned this identity so that no two projects share a look, a route map or an interaction style. The most recent projects it differs from: Perps and Prediction Markets (Solana Foundation) (D2, S3, L7, K6); 2026 Bittensor Global Hackathon (D3, S4, L6, K4); Green Shift Hacks (D10, S6, L3, K2). It is not a suggestion. Tie the product's own nouns to it; do not swap any row for a familiar one.

## Direction: D20 clayblock

Full terracotta color blocks with cream type and cream cards.

Surface treatment: Whole sections are flat terracotta blocks, content sits on cream cards with dark ink text, big serif headlines in cream directly on the block, no shadows, no gradients.

Every hex in app/globals.css comes from the key block above. RADIUS soft means 0.375rem on every card, panel and control. ON_ACCENT is the text color on an ACCENT fill. The semantic colors (OK, WARN, BAD) mark state only, never brand.

## Structure: S2 landing-workspace

A story landing page that leads into a separate workspace, with shareable result pages.

Route map (name the bracketed parts with the product's own words):
- `/` : the landing page
- `/<verb>` : the workspace, named with the product's own verb (for example `/measure`, never `/app` or `/dashboard`)
- `/<verb>/[id]` : one result as its own shareable page
- `/how` : method and sponsor tech

Rules:
- the landing's one CTA opens the workspace with an example already loaded
- every result has its own URL and a share or copy-link control
- the header has at most three links plus the CTA

## Archetype: L5 bands (the composition of the home route)

Stacked full-width horizontal bands alternating ground and surface colors, each band one sentence plus one artifact (figure, live frame, or control).

MUSTs: at least 4 bands; bands alternate surface color from the IDENTITY ramp; one band is the CTA band.
Bans: columns inside a band at lg; cards inside bands.

## Motion: M3 scale (the entrance signature)

scale(0.96) to 1 plus fade, ease-out, 380ms. One keyframe block implements it; every keyframe name starts with `velmar-`. A `prefers-reduced-motion: reduce` block disables it.

## Interaction kit: K5 dataviz

D3 for the math, React for the SVG, Motion for the transitions: data as the main visual.

Packages for package.json dependencies: "d3": "^7.9.2", "motion": "^14.14.0". devDependencies: "@types/d3": "^7.4.3".

Typical import: `import * as d3 from "d3"; import { motion } from "motion/react";`

Signature interactions (the scaffold ships the first; all three exist by the end of the frontend phase):
1. a hero chart drawn in SVG from the real seed with d3 scales and shapes, entering by line draw (`pathLength`) or bar growth
2. a brush, scrubber or hover crosshair that rewrites a sentence on the page ("on <date> the value was <n>")
3. an animated switch between two views of the same data (for example per day and cumulative) with interpolated shapes

Rules:
- d3 does math only (scale, shape, array); React renders the SVG; never `d3.select` DOM mutation
- every chart has a text summary for screen readers
- add the packages above to package.json `dependencies` (and `devDependencies` where listed) with exactly these ranges; the runner installs them
- every import of a kit package lives in a component that starts with `"use client"`
- server HTML must be readable with JavaScript off: never server-render content at opacity 0 or off screen; animate from the visible state or on interaction
- honor `prefers-reduced-motion: reduce`: the content and every control stay usable with motion off
- every interaction is driven by the real seed data; a decorative animation with no product meaning does not count as a signature

## Amendments (append-only; later phases add dated lines here, never edit anything above)

- 2026-12-03 (phase 5): scene-1 sits in band 2, not the hero, because the first screen's artifact is the live data chart (signature 1) with its milestone picker and sentence.
- 2026-12-03 (phase 5): from band 2 on, `velmar-enter` also runs on the scroll timeline (`animation-timeline: view()`) inside `@supports`, with `transform-origin` alternating left and right by band; still one keyframe block, and reduced motion turns it off.
- 2026-12-03 (phase 5): signature 3 is the "Both lines" / "Gap" switch on the room chart: the same points morph between the two probability lines and the gap in points around zero.
