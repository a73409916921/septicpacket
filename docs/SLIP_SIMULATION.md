# Closing-slip simulation (added 2026-12-25)

## Problem
`closingRisk` answers per property: valid at closing, tight, or dead.
An agent/brokerage with a book of septic closings needs the portfolio
question: **if escrow slips a week or two, which inspections break?**
Pierce's 6-month window makes this sharp; a slip that is harmless in
King (12mo) can kill a Pierce packet.

## Module: `slipSimulation` in `src/closing.js` (pure, read-only)
`slipSimulation(properties, today, {slipDays=[7,14,30], bufferDays, leadDays})`
shifts every `closingDate` by each scenario amount and recomputes
`closingRisk` with the sourced county windows in `src/counties.js`.
Stored closing dates are never changed.

Per scenario it returns state `counts`, `worsened` (state got strictly
worse vs baseline), `newlyExposed` (was safe/tight, now
`expires-before-closing` at the slipped closing, with slipped date +
expiry), and a plain-English `verdict`. Already-exposed,
`unknown-validity` (no published county window), and `no-closing-date`
properties never fabricate a transition. Slip amounts are sanitized
(deduped, sorted, 0–365); buffer/lead remain planning assumptions,
not county rules.

## Integration
- API: `GET /api/closing-risk/slip?days=7,14,30&bufferDays=&leadDays=`
- UI: whole-book slip line under the demo summary
  (`+7d → N newly expired, M worsened · …`), unfiltered by search/status.

## Run / test
```bash
cd septicpacket-mvp
node --test        # 35 tests (30 existing + 5 slip)
node src/server.js # http://localhost:8000
```

## Honesty box
Pricing/WTP remains hypothesis ($29/packet etc. in README); **no
customer evidence yet**. County windows are the 2026-12-20 sourced
snapshot in `src/counties.js` — verify with the local health
jurisdiction. Not legal advice. Nobody contacted; no spending/signups.
