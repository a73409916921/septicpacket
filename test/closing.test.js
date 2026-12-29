import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { closingRisk, portfolioClosingRisk } from "../src/closing.js";
import { readiness, packetSummary, CHECKLIST } from "../src/logic.js";
import { createApp } from "../src/server.js";

const TODAY = new Date("2026-12-20T00:00:00Z");
const allDone = Object.fromEntries(CHECKLIST.map((i) => [i.key, true]));
const prop = (o = {}) => ({
  id: "p1", address: "1 Test Ln", city: "Tacoma", county: "Pierce",
  systemType: "Gravity", agent: "A", inspector: "I",
  closingDate: "2027-03-01", lastInspection: "2026-10-01",
  checklist: { ...allDone }, records: [], ...o,
});

test("expires-before-closing: valid today, dead at closing (Pierce 6mo)", () => {
  // Inspected 2026-10-01 + 6mo = expires 2027-04-01... use earlier date:
  const r = closingRisk(prop({ lastInspection: "2026-08-15" }), TODAY);
  assert.equal(r.state, "expires-before-closing"); // expires 2027-02-15 < closing 2027-03-01
  assert.equal(r.expiresOn, "2027-02-15");
  assert.equal(r.daysValidAtClosing, -14);
  assert.equal(r.earliestSafeInspectionDate, "2026-09-01"); // closing - 6mo
  assert.equal(r.reorderByDate, "2027-02-08"); // closing - 21d lead
  assert.match(r.action, /Re-inspect/);
});

test("readiness blocks on expires-before-closing even with full checklist", () => {
  const r = readiness(prop({ lastInspection: "2026-08-15" }), TODAY);
  assert.equal(r.inspection.state, "expiring"); // still valid today
  assert.equal(r.status, "blocked");
  assert.match(r.blockers[0], /expires .* before closing/);
  assert.equal(r.closingRisk.state, "expires-before-closing");
});

test("safe / tight-at-closing / slip tolerance", () => {
  const safe = closingRisk(prop({ county: "King", lastInspection: "2026-12-01" }), TODAY);
  assert.equal(safe.state, "safe");
  assert.ok(safe.slipToleranceDays > 14);
  // King 12mo: inspected 2026-03-10 expires 2027-03-10, 9d after closing.
  const tight = closingRisk(prop({ county: "King", lastInspection: "2026-03-10" }), TODAY);
  assert.equal(tight.state, "tight-at-closing");
  assert.equal(tight.daysValidAtClosing, 9);
  assert.equal(readiness(prop({ county: "King", lastInspection: "2026-03-10" }), TODAY).status, "at-risk");
  // Buffer is a planning assumption: bufferDays 0 makes 9d margin safe.
  assert.equal(closingRisk(prop({ county: "King", lastInspection: "2026-03-10" }), TODAY, { bufferDays: 0 }).state, "safe");
});

test("expired / missing / unknown-validity / no-closing-date never fabricate", () => {
  assert.equal(closingRisk(prop({ lastInspection: "2026-01-01" }), TODAY).state, "expired");
  const missing = closingRisk(prop({ lastInspection: null }), TODAY);
  assert.equal(missing.state, "missing-inspection");
  assert.equal(missing.reorderByDate, "2027-02-08");
  const unknown = closingRisk(prop({ county: "Whatcom", lastInspection: "2020-01-01" }), TODAY);
  assert.equal(unknown.state, "unknown-validity");
  assert.equal(unknown.expiresOn, null);
  assert.equal(closingRisk(prop({ closingDate: null }), TODAY).state, "no-closing-date");
  // Invalid opts fall back to defaults instead of crashing.
  assert.equal(closingRisk(prop(), TODAY, { bufferDays: -5, leadDays: "x" }).bufferDays, 14);
});

test("Kitsap alternative window applies at closing too", () => {
  const base = { county: "Kitsap", lastInspection: "2025-06-01", closingDate: "2027-03-01" };
  assert.equal(closingRisk(prop(base), TODAY).state, "safe"); // 36mo standard
  assert.equal(closingRisk(prop({ ...base, systemType: "Proprietary (ATU)" }), TODAY).state, "expired"); // 12mo alt
});

test("portfolioClosingRisk sorts worst-first", () => {
  const rows = portfolioClosingRisk([
    prop({ id: "safe", county: "King", lastInspection: "2026-12-01" }),
    prop({ id: "dead", lastInspection: "2026-08-15" }),
    prop({ id: "gone", lastInspection: "2026-01-01" }),
  ], TODAY);
  assert.deepEqual(rows.map((r) => r.id), ["gone", "dead", "safe"]);
});

test("packet exports carry the at-closing line", () => {
  assert.match(packetSummary(prop({ lastInspection: "2026-08-15" }), TODAY), /At closing: .*before closing/);
});

let server, base, dir;
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "septicpacket-closing-"));
  ({ server } = createApp({ dataFile: path.join(dir, "db.json"), today: () => TODAY }));
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(dir, { recursive: true, force: true });
});

test("API: per-property and portfolio closing-risk", async () => {
  const created = await (await fetch(`${base}/api/properties`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ address: "9 Risk Rd", city: "Tacoma", county: "Pierce",
      closingDate: "2027-03-01", lastInspection: "2026-08-15" }),
  })).json();
  const id = created.property.id;
  assert.equal(created.property.readiness.closingRisk.state, "expires-before-closing");
  const one = await (await fetch(`${base}/api/properties/${id}/closing-risk?leadDays=30`)).json();
  assert.equal(one.closingRisk.reorderByDate, "2027-01-30");
  const all = await (await fetch(`${base}/api/closing-risk`)).json();
  assert.ok(Array.isArray(all.properties) && all.properties.length >= 1);
  assert.ok(all.properties.some((r) => r.id === id && r.risk.state === "expires-before-closing"));
});

test("impossible dates never roll over into a false safe", () => {
  // 2027-02-30 used to become Mar 2; 2026-09-31 became Oct 1.
  assert.equal(closingRisk(prop({ closingDate: "2027-02-30" }), TODAY).state, "no-closing-date");
  assert.equal(closingRisk(prop({ lastInspection: "2026-09-31" }), TODAY).state, "missing-inspection");
  assert.equal(closingRisk(prop({ closingDate: "banana" }), TODAY).state, "no-closing-date");
});

test("month-end validity clamps, never overflows", () => {
  // Pierce 6mo: inspected 2026-08-31 expires 2027-02-28, not Mar 3.
  const r = closingRisk(prop({ lastInspection: "2026-08-31", closingDate: "2027-03-01" }), TODAY);
  assert.equal(r.expiresOn, "2027-02-28");
  assert.equal(r.state, "expires-before-closing");
  assert.equal(r.daysValidAtClosing, -1);
});
