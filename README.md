# SepticPacket — MVP (round 2)

## What it is

SepticPacket assembles the **septic property-transfer packet** for Washington
home sales: which records the county requires, whether the inspection is still
valid under *that county's* window, what's blocking closing, and a printable
buyer packet at the end.

**Why now:** WA sellers on septic must already give buyers all available OSS
maintenance/repair records (WAC 246-272A-0270(1)(k)(i)); from **1 Feb 2027** an
authorized third-party transfer inspection is also required statewide
(0270(1)(k)(ii)), with results submitted to the local health jurisdiction.
Most Puget Sound counties already run their own sale programs — King
time-of-sale, Snohomish Report of Property Transfer, Pierce Report of System
Status, Kitsap Property Conveyance Inspection, Thurston Time of Transfer,
Clark/Whatcom current-report-on-file — each with different inspectors, forms,
fees, and validity windows. That fragmentation is the product.

Full research, scoring, primary-source verification, and corrections:
[`ideas.md`](ideas.md).

## Who it's for

- **Listing agents** with septic listings who don't want a records scramble in escrow.
- **OSS inspectors / O&M providers** delivering reports into a packet agents can hand over.
- Later: brokerages (portfolio view) and buyers (inheriting the property record).

**Pricing hypothesis (untested):** $29/property packet · $79/mo inspector team ·
$149/mo brokerage. Context: sellers already pay county fees at sale (e.g.
Snohomish RPT review $245; Pierce RSS listed at $480).

## Architecture

Dependency-free Node (≥18). No build step, no packages to install.

```
index.html            landing page + demo shell (How it works, county table, pricing)
styles.css
src/counties.js       county rule database (7 WA counties + statewide floor, each sourced)
src/logic.js          pure domain logic: readiness, county validity, packet exports (txt/md/html)
src/closing.js        closing-date risk + slip simulation + inspection window (docs/CLOSING_RISK.md, docs/SLIP_SIMULATION.md, docs/INSPECTION_WINDOW.md)
src/seed.js           demo data generator (dates relative to today)
src/server.js         Node http server: static files + REST API + JSON persistence
src/app.js            frontend, wired to the API (no localStorage)
test/logic.test.js    domain tests (county windows, readiness, exports)
test/api.test.js      API tests against a real server on an ephemeral port
data/db.json          runtime persistence (created on first run, gitignored)
ideas.md              Phase 1 report + round-2 evidence check
docs/DEMO.md          60-second demo script + real vs mocked
test-log.txt          latest full test run output
```

### REST API

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/health` | liveness + property count |
| GET | `/api/counties` | statewide floor + county rule profiles with sources |
| GET | `/api/properties?q=&status=` | list, search, filter by readiness status |
| POST | `/api/properties` | create (validated) |
| GET | `/api/properties/:id` | one property + readiness |
| GET | `/api/properties/:id/readiness` | readiness only (score, blockers, warnings, county rule, closingRisk) |
| GET | `/api/properties/:id/closing-risk?bufferDays=&leadDays=` | validity at closing, slip tolerance, reorder-by date |
| GET | `/api/closing-risk` | portfolio closing risk, worst-first |
| GET | `/api/closing-risk/slip?days=7,14,30` | closing-slip simulation: what breaks if every closing slips (docs/SLIP_SIMULATION.md) |
| GET | `/api/properties/:id/inspection-window?bufferDays=&leadDays=` | fresh-inspection date window: not-yet-open / open / order-by-passed (docs/INSPECTION_WINDOW.md) |
| PATCH | `/api/properties/:id/checklist` | toggle checklist items / set inspection date, inspector |
| POST | `/api/properties/:id/records` | append a record (pumping, repair, inspection…) |
| GET | `/api/properties/:id/transfer-applicability` | WA 2027-02-01 statewide rule vs county-now by transfer date (docs/TRANSFER_2027.md) |
| GET | `/api/properties/:id/packet?format=html\|md\|txt` | buyer packet export (HTML is print/PDF-ready) |
| DELETE | `/api/properties/:id` | remove |
| POST | `/api/reset` | restore seed demo data |

## Run it

```bash
cd septicpacket-mvp
node src/server.js          # or: npm start
# open http://localhost:8000
```

Environment: `PORT` (default 8000), `DATA_FILE` (default `data/db.json`).
Opening `index.html` as a file won't work for the demo — it needs the API;
the page will tell you so.

## Test it

```bash
node --test                 # or: npm test
```

Covers county-specific validity (Pierce 6-month report window vs King 12,
Kitsap 36/12, statewide unspecified → warning not fabricated expiry),
required-item differences per county, packet exports + HTML escaping, and the
full API surface including persistence to disk.

## What's real vs mocked

**Real:**
- County rule profiles for King, Snohomish, Pierce, Kitsap, Thurston, Clark,
  Whatcom + the statewide WAC floor, each with a source URL (snapshot
  2026-12-20, statewide floor rechecked 2026-12-29; see `src/counties.js`).
- Readiness logic applies the county's required items and validity window.
- Backend persistence, REST API, and packet exports (printable HTML, Markdown, text).

**Mocked / demo-only:**
- Seed listings, agents, and inspectors are fictional.
- No accounts/auth, payments, document uploads, e-signature, or county portal
  submission. Checklist state is self-reported — nothing verifies a document.
- County rules are a maintained-by-hand snapshot, not a live feed. Rules,
  fees, and forms change; the UI links the source and says verify locally.
- Not legal advice.

## Next 3 validation steps

1. **Problem interviews (no building):** 5 WA listing agents with recent septic
   sales + 5 O&M inspectors in King/Snohomish/Pierce. Ask where the packet
   actually breaks: records hunt, validity surprises, county review time?
   Kill criterion: if agents say the county/inspector already handles it end
   to end and they'd pay $0, stop.
2. **Concierge packet test:** manually assemble packets for 3 real listings
   (with permission) using the demo + county sources; measure time saved vs
   the agent's current process and test the $29 price with a real payment link.
3. **Inspector distribution test:** offer 2 inspector firms a free branded
   packet delivery link for their next 10 sale inspections; measure whether
   agents open/forward it. If inspectors won't distribute, the moat loop
   doesn't start and pricing/channel assumptions need rework.
