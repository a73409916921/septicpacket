# Inspection window (SepticPacket)

`inspectionWindow(property, today, {bufferDays, leadDays})` in
`src/closing.js`, exposed at
`GET /api/properties/:id/inspection-window?bufferDays=&leadDays=`.

A fresh transfer inspection must be **dated** inside
`[closingDate − county validityMonths, closingDate]` to still be valid at
closing, and **ordered** by `closingDate − leadDays` (default 21d planning
assumption, not a county rule). States:

- `not-yet-open` — inspecting today would itself expire before closing
  (e.g. Pierce 6-month window vs a long escrow); book for a date
  on/after `windowStart`, do not pull it earlier.
- `open` — window open and order-by still ahead.
- `order-by-passed` — assumed lead time no longer fits; expedite.
- `not-needed` — existing inspection already safe at closing.
- `unknown-validity` — county publishes no fixed window; no window start
  is fabricated, verify with the local health jurisdiction.
- `no-closing-date` / `closing-passed`.

Reuses the sourced county windows in `src/counties.js`; adds no new legal
claims. Pricing/WTP hypothesis only; no customer evidence. Not legal advice.

Run: `node --test` (42/42 at ship). Demo: `node src/server.js`, then
`curl localhost:8000/api/properties/<id>/inspection-window`.
