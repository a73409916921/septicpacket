// Frontend wired to the Node REST API (no localStorage).
// If the API is unreachable (e.g. opened as a static file), show how to run it.
import { CHECKLIST } from "./logic.js";

const $ = (sel) => document.querySelector(sel);
let properties = [];
let selectedId = null;

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}
const statusLabel = (s) => ({ ready: "Ready", "at-risk": "At risk", blocked: "Blocked" }[s] ?? s);

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { "content-type": "application/json" },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data.errors ?? [`Request failed (${res.status})`]).join(". "));
  return data;
}

async function load() {
  const q = encodeURIComponent($("#search").value);
  const status = encodeURIComponent($("#statusFilter").value);
  try {
    const data = await api(`/api/properties?q=${q}&status=${status}`);
    properties = data.properties;
    $("#apiError").hidden = true;
  } catch (err) {
    properties = [];
    const box = $("#apiError");
    box.hidden = false;
    box.innerHTML = `<strong>API not reachable.</strong> Run <code>node src/server.js</code> and open
      <code>http://localhost:8000</code> — the demo now persists server-side instead of localStorage. (${esc(err.message)})`;
  }
  if (!properties.some((p) => p.id === selectedId)) selectedId = properties[0]?.id ?? null;
  render();
  // Whole-book slip simulation (unfiltered): what breaks if closings slip?
  try {
    const sim = await api("/api/closing-risk/slip?days=7,14,30");
    $("#slipSim").textContent = "Closing-slip simulation (whole book): " +
      sim.scenarios.map((s) => `+${s.slipDays}d → ${s.newlyExposed.length} newly expired, ${s.worsened.length} worsened`).join(" · ");
  } catch { $("#slipSim").textContent = ""; }
}

function render() {
  const counts = { ready: 0, "at-risk": 0, blocked: 0 };
  for (const p of properties) counts[p.readiness.status] += 1;
  $("#summary").textContent = properties.length
    ? `${properties.length} shown · ${counts.ready} ready · ${counts["at-risk"]} at risk · ${counts.blocked} blocked`
    : "";

  $("#propertyList").innerHTML = properties.length
    ? properties.map((p) => {
        const r = p.readiness;
        return `
        <button type="button" class="card property ${p.id === selectedId ? "selected" : ""}" data-id="${esc(p.id)}">
          <span class="badge ${r.status}">${statusLabel(r.status)}</span>
          <h3>${esc(p.address)}</h3>
          <div>${esc(p.city)} · ${esc(p.county)} County · ${esc(p.systemType)}</div>
          <div class="meter"><div style="width:${r.score}%"></div></div>
          <div>${r.score}% ready · closes ${esc(p.closingDate || "—")}${r.daysToClosing !== null ? ` (${r.daysToClosing}d)` : ""}</div>
          <div class="muted">${esc(r.inspection.label)}</div>
        </button>`;
      }).join("")
    : `<div class="card">No listings match. Clear the search or add a property below.</div>`;

  for (const el of document.querySelectorAll(".property")) {
    el.addEventListener("click", () => { selectedId = el.dataset.id; render(); });
  }
  renderDetail();
}

function renderDetail() {
  const p = properties.find((x) => x.id === selectedId);
  const box = $("#propertyDetail");
  if (!p) { box.innerHTML = "<p>Select a listing to see its packet.</p>"; return; }
  const r = p.readiness;
  const requiredKeys = new Set(r.requiredKeys);

  box.innerHTML = `
    <span class="badge ${r.status}">${statusLabel(r.status)}</span>
    <h3>${esc(p.address)}, ${esc(p.city)} — ${esc(p.county)} County</h3>
    <p class="muted"><strong>${esc(r.countyRule.program)}</strong><br>
    Who can inspect: ${esc(r.countyRule.whoCanInspect)}<br>
    ${esc(r.countyRule.validityNote)} <a href="${esc(r.countyRule.source)}" target="_blank" rel="noreferrer">County source ↗</a></p>
    <p>${esc(p.systemType)} · ${esc(p.tankGallons ?? "unknown")} gal tank · installed ${esc(p.installedYear ?? "unknown")}<br>
    Agent: ${esc(p.agent || "—")} · Inspector: ${esc(p.inspector || "not assigned")}<br>
    Closing: <strong>${esc(p.closingDate || "not set")}</strong>${r.daysToClosing !== null ? ` (${r.daysToClosing} days)` : ""}
    · ${esc(r.inspection.label)}</p>
    <div class="meter"><div style="width:${r.score}%"></div></div>
    <p><strong>${r.score}%</strong> of ${esc(p.county)}-required items complete.</p>
    ${r.blockers.length
      ? `<div class="blockers"><strong>Blockers</strong><ul>${r.blockers.map((b) => `<li>${esc(b)}</li>`).join("")}</ul></div>`
      : `<div class="ok-box"><strong>No blockers.</strong> This packet is ready to hand to the buyer.</div>`}
    ${r.warnings.length ? `<p class="muted">⚠️ ${r.warnings.map(esc).join("<br>⚠️ ")}</p>` : ""}
    <h4>Records checklist</h4>
    <ul class="checklist">
      ${CHECKLIST.map((item) => `
        <li><label>
          <input type="checkbox" data-key="${item.key}" ${p.checklist?.[item.key] ? "checked" : ""} />
          <span>${esc(item.label)} ${requiredKeys.has(item.key) ? '<span class="req">required here</span>' : ""}</span>
        </label></li>`).join("")}
    </ul>
    <h4>Records on file</h4>
    <ul>${(p.records ?? []).map((rec) => `<li>${esc(rec.date)} · ${esc(rec.type)} · <span class="muted">${esc(rec.source)}</span></li>`).join("") || "<li>None yet</li>"}</ul>
    <form id="recordForm" class="toolbar">
      <label>Add record <input name="type" required placeholder="e.g. Pumping, 1,200 gal" /></label>
      <label>Source <input name="source" placeholder="Company / county" /></label>
      <button class="button small" type="submit">Add</button>
    </form>
    <div class="cta-row">
      <a class="button primary" href="/api/properties/${encodeURIComponent(p.id)}/packet?format=html" target="_blank" rel="noreferrer">Open printable packet</a>
      <a class="button" href="/api/properties/${encodeURIComponent(p.id)}/packet?format=md" download>Download Markdown</a>
      <a class="button" href="/api/properties/${encodeURIComponent(p.id)}/packet?format=txt" download>Download .txt</a>
    </div>
  `;

  for (const cb of box.querySelectorAll('input[type="checkbox"][data-key]')) {
    cb.addEventListener("change", async () => {
      await api(`/api/properties/${encodeURIComponent(p.id)}/checklist`, {
        method: "PATCH", body: { checklist: { [cb.dataset.key]: cb.checked } },
      });
      await load();
    });
  }
  $("#recordForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await api(`/api/properties/${encodeURIComponent(p.id)}/records`, {
      method: "POST",
      body: { type: String(fd.get("type")), source: String(fd.get("source") || "") },
    });
    await load();
  });
}

let debounce;
$("#search").addEventListener("input", () => { clearTimeout(debounce); debounce = setTimeout(load, 200); });
$("#statusFilter").addEventListener("change", load);
$("#resetDemo").addEventListener("click", async () => { await api("/api/reset", { method: "POST" }); selectedId = null; await load(); });

$("#addForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const input = Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v).trim()]));
  try {
    const data = await api("/api/properties", { method: "POST", body: input });
    selectedId = data.property.id;
    $("#formError").textContent = "";
    e.target.reset();
    await load();
    document.querySelector("#demo").scrollIntoView({ behavior: "smooth" });
  } catch (err) {
    $("#formError").textContent = err.message;
  }
});

load();
