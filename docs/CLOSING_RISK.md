# Closing-date inspection risk (added 2026-12-24)

## Problem
Readiness checked inspection validity *today* and days-to-closing separately.
An inspection can be valid today and still expire before closing — the classic
escrow surprise, sharpest in Pierce County (6-month contractor-report window).
Nobody was computing validity *at the closing date*.

## Module: `src/closing.js` (pure, dependency-free)
`closingRisk(property, today, {bufferDays=14, leadDays=21})` reuses the sourced
county windows in `src/counties.js` (incl. Kitsap 36mo standard / 12mo
alternative). No new legal claims; counties with no published window
(Whatcom, statewide floor) return `unknown-validity`, never a fabricated expiry.

States: `safe` · `tight-at-closing` (expires ≤ bufferDays after closing;
`slipToleranceDays` = how far closing can slip) · `expires-before-closing`
(valid today, dead at closing) · `expired` · `missing-inspection` ·
`unknown-validity` · `no-closing-date`.

Also computes `earliestSafeInspectionDate` (closing − validity window: a fresh
inspection must be dated on/after this) and `reorderByDate` (closing − leadDays).
`bufferDays`/`leadDays` are planning assumptions, not county rules.
`portfolioClosingRisk(properties, today, opts)` sorts worst-first for an
agent/brokerage view.

## Integration
- `readiness()` now includes `closingRisk`; `expires-before-closing` is a
  blocker even with a complete checklist, `tight-at-closing` is a warning.
- Packet exports (txt/md/html) carry an "At closing:" line with the action.
- API: `GET /api/properties/:id/closing-risk?bufferDays=&leadDays=` and
  `GET /api/closing-risk` (portfolio, worst-first).

## Run / test
```bash
cd septicpacket-mvp
node --test        # 30 tests (20 existing + 10 closing)
node src/server.js # http://localhost:8000
```

## Honesty box
Pricing/WTP remains hypothesis ($29/packet etc. in README); **no customer
evidence yet**. County windows are the 2026-12-20 sourced snapshot in
`src/counties.js` — verify with the local health jurisdiction. Not legal advice.

Strict dates: impossible YYYY-MM-DD values (2027-02-30) are rejected, never rolled over; month-end validity clamps (Aug 31 + 6mo = Feb 28).
