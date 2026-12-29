# SepticPacket — 60-second demo

## Before you start

```bash
cd septicpacket-mvp
node src/server.js
# open http://localhost:8000
```

Click **Reset demo data** (in the Live demo section) if the seed listings have
been changed. No install step, no accounts, nothing to configure.

## The 60-second path

| Time | Click / do | Say |
|---|---|---|
| 0:00 | Land on the hero; point at the stat cards | "Washington has ~950,000 septic systems. Sellers already have to hand buyers every maintenance record, and from February 2027 an authorized transfer inspection is required statewide. But every county runs its own sale program — different forms, inspectors, and validity windows. That's the mess SepticPacket organizes." |
| 0:15 | Scroll to **Live demo**. Point at the list sorted by closing date | "Four seed listings, sorted by closing date, each scored against *its own county's* rules — not a generic checklist." |
| 0:25 | Click the **Graham / Pierce County** listing | "Pierce is the trap: the contractor inspection report is only accepted for 6 months before the county RSS application. This one expired 149 days ago under Pierce's window — the same report would still be current in King County. SepticPacket catches that at listing time, not in escrow." |
| 0:40 | Tick **Seller disclosure** in the checklist; watch the score move. Reload the page | "Checklist state persists server-side via the API — reload-safe. Required items differ by county: Pierce and Thurston require pumping records, Snohomish and King require the as-built." |
| 0:50 | Click **Open printable packet** | "One click produces the buyer packet: checklist, blockers, records, who may inspect, and the county source link. Print it or save as PDF; Markdown and text exports too." |
| 1:00 | Back to the app; point at pricing | "Pricing hypothesis: $29 per packet — small next to the $245–$480 county fees sellers already pay — $79/mo for inspector teams, $149/mo for brokerages. Next step is interviews, not more features." |

Optional if asked: **Add a property** (try county "Thurston" — it demands the
most items), search/filter by status, or `GET /api/counties` to show the sourced
rule database behind the UI.

## What is real vs mocked

**Real**
- County rule profiles for King, Snohomish, Pierce, Kitsap, Thurston, Clark,
  and Whatcom, plus the statewide WAC 246-272A-0270 floor — each with a source
  URL, snapshot checked 2026-12-20 (`src/counties.js`).
- Readiness logic: county-specific required items and inspection-validity
  windows; unspecified validity (Whatcom/statewide) is a warning, never a
  fabricated expiry.
- Node backend with REST API and JSON persistence (`data/db.json`), packet
  exports (printable HTML, Markdown, text), and a 20-test suite.

**Mocked / demo-only**
- Seed listings, agents, inspectors, and records are fictional; dates are
  generated relative to today so the demo always looks current.
- No accounts/auth, payments, document uploads, e-signature, or submission to
  county portals. Checklist ticks are self-reported — nothing verifies that a
  document exists or is correct.
- County rules are a hand-maintained snapshot, not a live feed. Fees, forms,
  and validity windows change; the app links each county source and says to
  verify with the local health jurisdiction.
- Pricing is a hypothesis. Nothing is for sale; this is not legal advice.
