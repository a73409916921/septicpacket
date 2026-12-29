import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addMonths, daysBetween, inspectionStatus, readiness,
  filterProperties, packetSummary, packetMarkdown, packetHtml, validateProperty, CHECKLIST,
} from "../src/logic.js";
import { makeSeed } from "../src/seed.js";

const TODAY = new Date("2026-12-20T00:00:00Z");
const allDone = Object.fromEntries(CHECKLIST.map((i) => [i.key, true]));

function prop(overrides = {}) {
  return {
    id: "p1", address: "1 Test Ln", city: "Olympia", county: "King",
    systemType: "Gravity", tankGallons: 1000, installedYear: 2000,
    agent: "A", inspector: "I", closingDate: "2027-02-01",
    lastInspection: "2026-12-01", checklist: { ...allDone }, records: [],
    ...overrides,
  };
}

test("addMonths crosses year boundary", () => {
  assert.equal(addMonths("2026-12-01", 12).toISOString().slice(0, 10), "2027-12-01");
});

test("daysBetween is signed and date-only", () => {
  assert.equal(daysBetween("2026-12-20", "2027-01-20"), 31);
  assert.equal(daysBetween("2027-01-20", "2026-12-20"), -31);
});

test("inspectionStatus: missing / expired / expiring / current", () => {
  assert.equal(inspectionStatus(prop({ lastInspection: null }), TODAY).state, "missing");
  assert.equal(inspectionStatus(prop({ lastInspection: "2025-01-01" }), TODAY).state, "expired");
  assert.equal(inspectionStatus(prop({ lastInspection: "2026-01-15" }), TODAY).state, "expiring");
  assert.equal(inspectionStatus(prop({ lastInspection: "2026-12-01" }), TODAY).state, "current");
});

test("readiness: complete packet is ready with no blockers", () => {
  const r = readiness(prop(), TODAY);
  assert.equal(r.status, "ready");
  assert.equal(r.score, 100);
  assert.deepEqual(r.blockers, []);
});

test("readiness: missing required items block and score drops", () => {
  const r = readiness(prop({ checklist: { ...allDone, inspectionReport: false, countySubmission: false } }), TODAY);
  assert.equal(r.status, "blocked");
  assert.equal(r.score, 60); // King requires 5 items, 2 missing
  assert.equal(r.blockers.length, 2);
});

test("readiness: expired inspection blocks even if checklist is ticked", () => {
  const r = readiness(prop({ lastInspection: "2025-06-01" }), TODAY);
  assert.equal(r.status, "blocked");
  assert.match(r.blockers[0], /expired/);
});

test("readiness: closing urgency buckets", () => {
  assert.equal(readiness(prop({ closingDate: "2026-12-30" }), TODAY).urgency, "closing-soon");
  assert.equal(readiness(prop({ closingDate: "2027-06-01" }), TODAY).urgency, "comfortable");
});

test("filterProperties searches and filters by status, sorted by closing", () => {
  const seed = makeSeed(TODAY);
  const king = filterProperties(seed, "king", "all", TODAY);
  assert.ok(king.length >= 1 && king.every((p) => `${p.city} ${p.county}`.toLowerCase().includes("king")));
  const blocked = filterProperties(seed, "", "blocked", TODAY);
  assert.ok(blocked.length >= 1);
  assert.ok(blocked.every((p) => readiness(p, TODAY).status === "blocked"));
  const all = filterProperties(seed, "", "all", TODAY);
  const dates = all.map((p) => p.closingDate);
  assert.deepEqual(dates, [...dates].sort());
});

test("seed data covers ready and blocked states", () => {
  const statuses = new Set(makeSeed(TODAY).map((p) => readiness(p, TODAY).status));
  assert.ok(statuses.has("ready"));
  assert.ok(statuses.has("blocked"));
});

test("packetSummary contains address, checklist and disclaimer", () => {
  const text = packetSummary(prop(), TODAY);
  assert.match(text, /1 Test Ln/);
  assert.match(text, /\[x\] Transfer inspection report/);
  assert.match(text, /Not legal advice/);
});

test("validateProperty requires address/city/county", () => {
  assert.equal(validateProperty({}).length, 3);
  assert.deepEqual(validateProperty({ address: "1", city: "2", county: "3" }), []);
});

test("county rules change required items and validity (Pierce 6mo vs King 12mo)", () => {
  const base = { lastInspection: "2026-05-01", checklist: { ...allDone, pumpingRecord: false } };
  const pierce = readiness(prop({ ...base, county: "Pierce" }), TODAY);
  assert.equal(pierce.inspection.state, "expired"); // >6 months old
  assert.ok(pierce.requiredKeys.includes("pumpingRecord"));
  assert.equal(pierce.status, "blocked");
  const king = readiness(prop({ ...base, county: "King" }), TODAY);
  assert.equal(king.inspection.state, "current"); // within 12 months
  assert.ok(!king.requiredKeys.includes("pumpingRecord"));
});

test("unknown county falls back to statewide floor with unspecified validity", () => {
  const r = readiness(prop({ county: "Ferry", lastInspection: "2020-01-01" }), TODAY);
  assert.equal(r.inspection.state, "unknown-validity");
  assert.equal(r.status, "at-risk"); // warning, not a fabricated expiry blocker
  assert.match(r.countyRule.program, /246-272A-0270/);
});

test("Kitsap alternative systems get the 12-month window, standard gets 36", () => {
  const std = readiness(prop({ county: "Kitsap", systemType: "Gravity", lastInspection: "2024-06-01" }), TODAY);
  assert.equal(std.inspection.state, "current");
  const alt = readiness(prop({ county: "Kitsap", systemType: "Proprietary treatment (ATU)", lastInspection: "2024-06-01" }), TODAY);
  assert.equal(alt.inspection.state, "expired");
  assert.ok(alt.requiredKeys.includes("proprietaryInspection"));
});

test("packetMarkdown and packetHtml are real exports with county source", () => {
  const md = packetMarkdown(prop({ county: "Snohomish" }), TODAY);
  assert.match(md, /# Septic Transfer Packet/);
  assert.match(md, /snohd\.org/);
  const html = packetHtml(prop({ county: "King", address: "<script>x</script>" }), TODAY);
  assert.match(html, /<!doctype html>/);
  assert.match(html, /Print \/ save as PDF/);
  assert.ok(!html.includes("<script>x</script>")); // escaped
});
