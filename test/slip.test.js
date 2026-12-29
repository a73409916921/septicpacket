import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { slipSimulation } from "../src/closing.js";
import { CHECKLIST } from "../src/logic.js";
import { createApp } from "../src/server.js";

const TODAY = new Date("2026-12-20T00:00:00Z");
const allDone = Object.fromEntries(CHECKLIST.map((i) => [i.key, true]));
const prop = (o = {}) => ({
  id: "p1", address: "1 Test Ln", city: "Tacoma", county: "King",
  systemType: "Gravity", agent: "A", inspector: "I",
  closingDate: "2027-03-01", lastInspection: "2026-03-10", // King 12mo -> expires 2027-03-10, 9d after closing
  checklist: { ...allDone }, records: [], ...o,
});

test("slip breaks a tight closing: +7 tightens, +14 newly expires", () => {
  const r = slipSimulation([prop()], TODAY, { slipDays: [7, 14] });
  assert.equal(r.baseline.counts["tight-at-closing"], 1);
  const [s7, s14] = r.scenarios;
  assert.equal(s7.counts["tight-at-closing"], 1);
  assert.equal(s7.newlyExposed.length, 0);
  assert.equal(s14.counts["expires-before-closing"], 1);
  assert.equal(s14.newlyExposed.length, 1);
  assert.equal(s14.newlyExposed[0].from, "tight-at-closing");
  assert.equal(s14.newlyExposed[0].slippedClosingDate, "2027-03-15");
  assert.equal(s14.newlyExposed[0].expiresOn, "2027-03-10");
  assert.match(s14.verdict, /14d slip kills 1/);
});

test("safe portfolio: default scenarios break nothing; inputs not mutated", () => {
  const safe = prop({ lastInspection: "2026-12-01" }); // expires 2027-12-01
  const r = slipSimulation([safe], TODAY);
  assert.deepEqual(r.scenarios.map((s) => s.slipDays), [7, 14, 30]);
  for (const s of r.scenarios) {
    assert.equal(s.worsened.length, 0);
    assert.match(s.verdict, /breaks nothing/);
  }
  assert.equal(safe.closingDate, "2027-03-01");
  assert.match(r.note, /no customer evidence/);
});

test("already-exposed / unknown-validity / no-closing-date never newly exposed", () => {
  const book = [
    prop({ id: "a", county: "Pierce", lastInspection: "2026-08-15" }), // expires 2027-02-15 < closing
    prop({ id: "b", county: "Whatcom", lastInspection: "2020-01-01" }), // no fixed window
    prop({ id: "c", closingDate: null }),
  ];
  const r = slipSimulation(book, TODAY, { slipDays: [30] });
  assert.equal(r.scenarios[0].newlyExposed.length, 0);
  assert.equal(r.scenarios[0].counts["expires-before-closing"], 1);
  assert.equal(r.scenarios[0].counts["unknown-validity"], 1);
  assert.equal(r.scenarios[0].counts["no-closing-date"], 1);
});

test("slipDays sanitized: deduped, sorted, invalid/out-of-range dropped", () => {
  const r = slipSimulation([prop()], TODAY, { slipDays: [30, 7, 7, -5, "x", 9999] });
  assert.deepEqual(r.scenarios.map((s) => s.slipDays), [7, 30]);
  assert.equal(slipSimulation([], TODAY).total, 0);
});

let server, base, dir;
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "septicpacket-slip-"));
  ({ server } = createApp({ dataFile: path.join(dir, "db.json"), today: () => TODAY }));
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(dir, { recursive: true, force: true });
});

test("API: GET /api/closing-risk/slip?days= + UI wired", async () => {
  const res = await fetch(`${base}/api/closing-risk/slip?days=14,30`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.deepEqual(json.scenarios.map((s) => s.slipDays), [14, 30]);
  assert.ok(json.total > 0);
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const app = await readFile(new URL("../src/app.js", import.meta.url), "utf8");
  assert.match(html, /id="slipSim"/);
  assert.match(app, /closing-risk\/slip/);
});
