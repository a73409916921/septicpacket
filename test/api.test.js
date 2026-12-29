import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createApp } from "../src/server.js";

let server, base, dir, dataFile;
const TODAY = new Date("2026-12-20T00:00:00Z");

before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "septicpacket-"));
  dataFile = path.join(dir, "db.json");
  ({ server } = createApp({ dataFile, today: () => TODAY }));
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(dir, { recursive: true, force: true });
});

async function req(method, url, body) {
  const res = await fetch(`${base}${url}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* html/md/txt */ }
  return { status: res.status, text, json, type: res.headers.get("content-type") };
}

test("health + counties endpoints", async () => {
  const health = await req("GET", "/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.json.ok, true);
  const counties = await req("GET", "/api/counties");
  assert.equal(counties.json.counties.length, 7);
  assert.ok(counties.json.counties.every((c) => c.source.startsWith("http")));
  assert.match(counties.json.statewide.program, /246-272A-0270/);
});

test("seeded properties list with readiness; filter works", async () => {
  const all = await req("GET", "/api/properties");
  assert.equal(all.json.properties.length, 4);
  assert.ok(all.json.properties.every((p) => p.readiness && p.readiness.countyRule));
  const blocked = await req("GET", "/api/properties?status=blocked");
  assert.ok(blocked.json.properties.length >= 1);
  assert.ok(blocked.json.properties.every((p) => p.readiness.status === "blocked"));
  const search = await req("GET", "/api/properties?q=woodinville");
  assert.equal(search.json.properties.length, 1);
});

test("create property validates and persists to JSON file", async () => {
  const bad = await req("POST", "/api/properties", { address: "1 Ln" });
  assert.equal(bad.status, 400);
  const created = await req("POST", "/api/properties", {
    address: "55 Test Rd", city: "Olympia", county: "Thurston",
    systemType: "Gravity", closingDate: "2027-02-10", lastInspection: "2026-12-01",
  });
  assert.equal(created.status, 201);
  const id = created.json.property.id;
  // Thurston requires pumping + as-built too, so a fresh packet is blocked.
  assert.equal(created.json.property.readiness.status, "blocked");
  assert.ok(created.json.property.readiness.requiredKeys.includes("pumpingRecord"));
  const onDisk = JSON.parse(await readFile(dataFile, "utf8"));
  assert.ok(onDisk.properties.some((p) => p.id === id));
  return id;
});

test("checklist patch + record add + readiness + packet exports", async () => {
  const created = await req("POST", "/api/properties", {
    address: "9 Packet Way", city: "Everett", county: "Snohomish",
    systemType: "Gravity", closingDate: "2027-03-01", lastInspection: "2026-12-15",
  });
  const id = created.json.property.id;
  const patched = await req("PATCH", `/api/properties/${id}/checklist`, {
    checklist: {
      inspectionReport: true, maintenanceRecords: true, sellerDisclosure: true,
      countySubmission: true, asBuilt: true,
    },
  });
  assert.equal(patched.json.property.readiness.status, "ready");
  assert.equal(patched.json.property.readiness.score, 100);

  const rec = await req("POST", `/api/properties/${id}/records`, { type: "Pumping, 1,200 gal", source: "Test Co" });
  assert.equal(rec.status, 201);
  assert.equal(rec.json.property.records.at(-1).type, "Pumping, 1,200 gal");

  const readinessRes = await req("GET", `/api/properties/${id}/readiness`);
  assert.equal(readinessRes.json.readiness.countyRule.county, "Snohomish");

  const html = await req("GET", `/api/properties/${id}/packet?format=html`);
  assert.match(html.type, /text\/html/);
  assert.match(html.text, /Septic Transfer Packet/);
  assert.match(html.text, /9 Packet Way/);
  const md = await req("GET", `/api/properties/${id}/packet?format=md`);
  assert.match(md.text, /# Septic Transfer Packet/);
  const txt = await req("GET", `/api/properties/${id}/packet?format=txt`);
  assert.match(txt.text, /SEPTIC TRANSFER PACKET/);
});

test("404s, static serving, and reset", async () => {
  assert.equal((await req("GET", "/api/properties/nope")).status, 404);
  const home = await req("GET", "/");
  assert.equal(home.status, 200);
  assert.match(home.text, /SepticPacket/);
  assert.equal((await req("GET", "/data/db.json")).status, 403);
  const reset = await req("POST", "/api/reset");
  assert.equal(reset.json.properties.length, 4);
});
