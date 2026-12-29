import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { inspectionWindow } from "../src/closing.js";

const TODAY = new Date("2026-12-20T00:00:00Z");
const prop = (o = {}) => ({ id: "p1", address: "1 Test Ln", county: "King",
  closingDate: "2027-03-01", lastInspection: "2026-03-10", ...o });

test("not-yet-open: inspecting before windowStart would expire before closing (Pierce 6mo)", () => {
  const r = inspectionWindow(prop({ county: "Pierce", closingDate: "2027-09-01", lastInspection: null }), TODAY);
  assert.equal(r.state, "not-yet-open");
  assert.equal(r.windowStart, "2027-03-01");
  assert.equal(r.windowEnd, "2027-09-01");
  assert.equal(r.orderByDate, "2027-08-11");
  assert.equal(r.needed, true);
  assert.ok(r.daysUntilWindowOpens > 0);
});

test("open: window already open, order-by still ahead", () => {
  const r = inspectionWindow(prop(), TODAY); // King 12mo, tight-at-closing
  assert.equal(r.state, "open");
  assert.equal(r.windowStart, "2026-03-01");
  assert.equal(r.orderByDate, "2027-02-08");
  assert.ok(r.daysUntilOrderBy > 0 && r.windowDays > 300);
});

test("order-by-passed: lead assumption no longer fits", () => {
  const r = inspectionWindow(prop(), new Date("2027-02-20T00:00:00Z"));
  assert.equal(r.state, "order-by-passed");
  assert.equal(r.daysUntilOrderBy, -12);
  assert.match(r.action, /expedited/);
});

test("not-needed when existing inspection is safe at closing", () => {
  const r = inspectionWindow(prop({ lastInspection: "2026-12-01" }), TODAY);
  assert.equal(r.state, "not-needed");
  assert.equal(r.needed, false);
});

test("unknown-validity and no-closing-date fabricate no window", () => {
  const u = inspectionWindow(prop({ county: "Nowhere" }), TODAY);
  assert.equal(u.state, "unknown-validity");
  assert.equal(u.windowStart, null);
  assert.equal(u.needed, null);
  const n = inspectionWindow(prop({ closingDate: null }), TODAY);
  assert.equal(n.state, "no-closing-date");
  assert.equal(n.windowEnd, null);
});

test("closing-passed and custom leadDays", () => {
  const r = inspectionWindow(prop(), new Date("2027-03-02T00:00:00Z"));
  assert.equal(r.state, "closing-passed");
  const c = inspectionWindow(prop(), TODAY, { leadDays: 7 });
  assert.equal(c.orderByDate, "2027-02-22");
});

let server, base, dir;
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "septic-iw-"));
  const { createApp } = await import("../src/server.js");
  ({ server } = createApp({ dataFile: path.join(dir, "db.json"), today: () => TODAY }));
  await new Promise((res) => server.listen(0, res));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { await new Promise((r) => server.close(r)); await rm(dir, { recursive: true, force: true }); });

test("API: GET /api/properties/:id/inspection-window", async () => {
  const list = await (await fetch(`${base}/api/properties`)).json();
  const id = list.properties[0].id;
  const r = await (await fetch(`${base}/api/properties/${id}/inspection-window?leadDays=7`)).json();
  assert.ok(r.inspectionWindow.state);
  assert.equal(r.inspectionWindow.leadDays, 7);
});
