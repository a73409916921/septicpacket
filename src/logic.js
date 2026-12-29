// Pure domain logic for SepticPacket. No DOM, no storage — unit-testable in Node.
import { countyRule, validityMonthsFor } from "./counties.js";
import { closingRisk } from "./closing.js";
export { closingRisk, portfolioClosingRisk, slipSimulation, inspectionWindow } from "./closing.js";

export const CHECKLIST = [
  { key: "inspectionReport", label: "Transfer inspection report (authorized inspector)", required: true },
  { key: "maintenanceRecords", label: "Maintenance & repair records for buyer", required: true },
  { key: "sellerDisclosure", label: "Seller disclosure statement (ch. 64.06 RCW)", required: true },
  { key: "countySubmission", label: "Inspection submitted to local health jurisdiction", required: true },
  { key: "pumpingRecord", label: "Most recent pumping record", required: false },
  { key: "asBuilt", label: "As-built / record drawing (or site sketch)", required: false },
  { key: "proprietaryInspection", label: "Proprietary treatment product inspection (if applicable)", required: false },
];

function toDate(value) {
  if (!value) return null;
  if (value instanceof Date) { const d = new Date(value); return Number.isNaN(d.getTime()) ? null : d; }
  // Strict YYYY-MM-DD: reject impossible dates (2027-02-30) instead of
  // letting Date silently roll them over and shift a deadline.
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value).trim());
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? d : null;
}

export function addMonths(date, months) {
  const d = toDate(date);
  if (!d) return null;
  // Clamp to month end: Aug 31 + 6mo = Feb 28, never Mar 3 (overflow would
  // inflate a validity window by days).
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(d.getUTCDate(), lastDay)));
}

export function daysBetween(from, to) {
  const a = toDate(from);
  const b = toDate(to);
  if (!a || !b) return null;
  const ms = Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate()) -
    Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate());
  return Math.round(ms / 86400000);
}

export function inspectionStatus(property, today = new Date(), rule = countyRule(property?.county)) {
  const last = toDate(property?.lastInspection);
  const validityMonths = validityMonthsFor(rule, property);
  if (!last) {
    return { state: "missing", expiresOn: null, daysLeft: null, validityMonths, label: "No transfer inspection on file" };
  }
  if (validityMonths === null || validityMonths === undefined) {
    return {
      state: "unknown-validity", expiresOn: null, daysLeft: null, validityMonths: null,
      label: `Inspection on file (${property.lastInspection}); ${rule.county} publishes no fixed validity window — verify currency`,
    };
  }
  const expiresOn = addMonths(last, validityMonths);
  const daysLeft = daysBetween(today, expiresOn);
  if (daysLeft < 0) {
    return { state: "expired", expiresOn, daysLeft, validityMonths, label: `Inspection expired ${Math.abs(daysLeft)}d ago (${rule.county} ${validityMonths}-month window)` };
  }
  if (daysLeft <= 60) {
    return { state: "expiring", expiresOn, daysLeft, validityMonths, label: `Inspection expires in ${daysLeft}d (${rule.county} ${validityMonths}-month window)` };
  }
  return { state: "current", expiresOn, daysLeft, validityMonths, label: `Inspection current (${daysLeft}d left, ${rule.county} ${validityMonths}-month window)` };
}

// Statewide transfer-inspection applicability by transfer/closing date.
// Primary: WAC 246-272A-0270(1)(k) rechecked 2026-12-29 at
// https://app.leg.wa.gov/wac/default.aspx?cite=246-272A-0270
// (i) records-to-buyer now; (ii) third-party inspection beginning
// 2027-02-01, health officer may remove it where compliance evidence +
// prior authorized inspection; (iii) proprietary per manufacturer from
// 2027-02-01; (iv) submit results to local health jurisdiction.
// County sale programs may already require inspection before that date.
export const WA_TRANSFER_INSPECTION_FROM = "2027-02-01";
export function transferApplicability(property, today = new Date()) {
  const rule = countyRule(property?.county);
  const countyNow = rule.county !== "Washington (statewide floor)";
  const transferDate = toDate(property?.closingDate) ? property.closingDate : null;
  const daysToRule = daysBetween(today, WA_TRANSFER_INSPECTION_FROM);
  const proprietary = /proprietary|atu|advan|glendon/i.test(property?.systemType ?? "");
  let state, label;
  if (!transferDate) {
    state = "unknown-date";
    label = `No transfer date set; statewide inspection applies to transfers from ${WA_TRANSFER_INSPECTION_FROM}${countyNow ? `, and ${rule.county} county program already applies` : ""}`;
  } else if (transferDate < WA_TRANSFER_INSPECTION_FROM) {
    state = countyNow ? "county-now-state-later" : "state-not-yet";
    label = countyNow
      ? `Transfer ${transferDate} is before statewide ${WA_TRANSFER_INSPECTION_FROM}, but ${rule.county} county program applies now`
      : `Transfer ${transferDate} is before statewide ${WA_TRANSFER_INSPECTION_FROM}; records-to-buyer duty still applies, verify county rules`;
  } else {
    state = "state-applies";
    label = `Transfer ${transferDate} is on/after ${WA_TRANSFER_INSPECTION_FROM}: authorized third-party inspection required statewide (health officer may remove it with compliance evidence + prior authorized inspection)${proprietary ? "; proprietary product inspection per manufacturer also applies" : ""}`;
  }
  return {
    state, label, transferDate, statewideFrom: WA_TRANSFER_INSPECTION_FROM,
    daysToRule, countyProgramAppliesNow: countyNow, county: rule.county,
    recordsDutyNow: true, waiverPossible: state === "state-applies",
    proprietaryInspectionApplies: proprietary && transferDate !== null && transferDate >= WA_TRANSFER_INSPECTION_FROM,
    source: "https://app.leg.wa.gov/wac/default.aspx?cite=246-272A-0270",
    checkedOn: "2026-12-29",
  };
}

export function requiredChecklist(property, rule = countyRule(property?.county)) {
  const keys = new Set(rule.requiredKeys ?? CHECKLIST.filter((i) => i.required).map((i) => i.key));
  // Proprietary systems need the manufacturer inspection (WAC 246-272A-0270(1)(k)(iii) from 2027-02-01).
  if (/proprietary|atu|advan|glendon/i.test(property?.systemType ?? "")) keys.add("proprietaryInspection");
  return CHECKLIST.filter((i) => keys.has(i.key));
}

export function readiness(property, today = new Date()) {
  const rule = countyRule(property?.county);
  const checklist = property?.checklist ?? {};
  const required = requiredChecklist(property, rule);
  const doneRequired = required.filter((i) => checklist[i.key]);
  const missing = required.filter((i) => !checklist[i.key]).map((i) => i.label);
  const insp = inspectionStatus(property, today, rule);
  const blockers = [...missing];
  const warnings = [];

  if (insp.state === "missing" && !blockers.some((b) => b.includes("inspection report"))) {
    blockers.unshift("No transfer inspection on file");
  }
  if (insp.state === "expired") blockers.unshift(insp.label);
  if (insp.state === "unknown-validity") warnings.push(insp.label);
  if (insp.state === "expiring") warnings.push(insp.label);
  // Valid today is not enough: it must still be valid at closing.
  const closing = closingRisk(property, today);
  if (closing.state === "expires-before-closing") blockers.unshift(closing.label);
  if (closing.state === "tight-at-closing") warnings.push(closing.label);

  const score = required.length ? Math.round((doneRequired.length / required.length) * 100) : 100;
  const daysToClosing = property?.closingDate ? daysBetween(today, property.closingDate) : null;

  let status = "ready";
  if (blockers.length > 0) status = "blocked";
  else if (warnings.length > 0 || (daysToClosing !== null && daysToClosing <= 14 && score < 100)) {
    status = "at-risk";
  }
  const urgency =
    daysToClosing === null ? "unknown"
    : daysToClosing < 0 ? "past-closing"
    : daysToClosing <= 14 ? "closing-soon"
    : daysToClosing <= 45 ? "closing-near"
    : "comfortable";

  return {
    score, status, blockers, warnings, missing,
    requiredKeys: required.map((i) => i.key),
    inspection: { ...insp, expiresOn: insp.expiresOn ? insp.expiresOn.toISOString().slice(0, 10) : null },
    daysToClosing, urgency, closingRisk: closing,
    transferApplicability: transferApplicability(property, today),
    countyRule: {
      county: rule.county, program: rule.program, inForce: rule.inForce,
      whoCanInspect: rule.whoCanInspect, validityNote: rule.validityNote, source: rule.source,
    },
  };
}

export function sortByClosing(properties) {
  return [...properties].sort((a, b) => String(a.closingDate ?? "9999").localeCompare(String(b.closingDate ?? "9999")));
}

export function filterProperties(properties, query = "", statusFilter = "all", today = new Date()) {
  const q = String(query).trim().toLowerCase();
  return sortByClosing(properties).filter((p) => {
    const hay = `${p.address} ${p.city} ${p.county} ${p.agent} ${p.systemType}`.toLowerCase();
    if (q && !hay.includes(q)) return false;
    if (statusFilter !== "all" && readiness(p, today).status !== statusFilter) return false;
    return true;
  });
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

export function packetSummary(property, today = new Date()) {
  const r = readiness(property, today);
  const requiredKeys = new Set(r.requiredKeys);
  const lines = [
    `SEPTIC TRANSFER PACKET — ${property.address}, ${property.city}, WA (${property.county} County)`,
    `County program: ${r.countyRule.program} · Who can inspect: ${r.countyRule.whoCanInspect}`,
    `System: ${property.systemType} · Tank: ${property.tankGallons ?? "unknown"} gal · Installed: ${property.installedYear ?? "unknown"}`,
    `Listing agent: ${property.agent || "—"} · Inspector: ${property.inspector || "not assigned"}`,
    `Closing date: ${property.closingDate || "not set"}${r.daysToClosing !== null ? ` (${r.daysToClosing} days)` : ""}`,
    `Readiness: ${r.score}% (${r.status}) · ${r.inspection.label}`,
    `At closing: ${r.closingRisk.label} Action: ${r.closingRisk.action}`,
    `2027 statewide rule: ${r.transferApplicability.label}`,
    "",
    "Checklist:",
    ...CHECKLIST.map((i) => `  [${property.checklist?.[i.key] ? "x" : " "}] ${i.label}${requiredKeys.has(i.key) ? " (required)" : ""}`),
    "",
    r.blockers.length ? `Blockers:\n${r.blockers.map((b) => `  - ${b}`).join("\n")}` : "Blockers: none",
    ...(r.warnings.length ? ["", `Warnings:\n${r.warnings.map((w) => `  - ${w}`).join("\n")}`] : []),
    "",
    "Records on file:",
    ...(property.records?.length
      ? property.records.map((rec) => `  - ${rec.date} · ${rec.type} · ${rec.source}`)
      : ["  - none yet"]),
    "",
    `County source: ${r.countyRule.source}`,
    "Note: Demo packet. Verify county requirements with the local health jurisdiction. Not legal advice.",
  ];
  return lines.join("\n");
}

export function packetMarkdown(property, today = new Date()) {
  const r = readiness(property, today);
  const requiredKeys = new Set(r.requiredKeys);
  return [
    `# Septic Transfer Packet`,
    ``,
    `**${property.address}, ${property.city}, WA (${property.county} County)**`,
    ``,
    `- County program: ${r.countyRule.program}`,
    `- Who can inspect: ${r.countyRule.whoCanInspect}`,
    `- System: ${property.systemType} · Tank: ${property.tankGallons ?? "unknown"} gal · Installed: ${property.installedYear ?? "unknown"}`,
    `- Listing agent: ${property.agent || "—"} · Inspector: ${property.inspector || "not assigned"}`,
    `- Closing date: ${property.closingDate || "not set"}${r.daysToClosing !== null ? ` (${r.daysToClosing} days)` : ""}`,
    `- Readiness: **${r.score}% (${r.status})** · ${r.inspection.label}`,
    `- At closing: ${r.closingRisk.label} Action: ${r.closingRisk.action}`,
    ``,
    `## Checklist`,
    ``,
    ...CHECKLIST.map((i) => `- [${property.checklist?.[i.key] ? "x" : " "}] ${i.label}${requiredKeys.has(i.key) ? " *(required)*" : ""}`),
    ``,
    `## Blockers`,
    ``,
    ...(r.blockers.length ? r.blockers.map((b) => `- ${b}`) : ["- None"]),
    ...(r.warnings.length ? [``, `## Warnings`, ``, ...r.warnings.map((w) => `- ${w}`)] : []),
    ``,
    `## Records on file`,
    ``,
    ...(property.records?.length
      ? property.records.map((rec) => `- ${rec.date} · ${rec.type} · ${rec.source}`)
      : ["- None yet"]),
    ``,
    `---`,
    `County source: ${r.countyRule.source}`,
    ``,
    `*Demo packet. Verify county requirements with the local health jurisdiction. Not legal advice.*`,
    ``,
  ].join("\n");
}

export function packetHtml(property, today = new Date()) {
  const r = readiness(property, today);
  const requiredKeys = new Set(r.requiredKeys);
  const rows = CHECKLIST.map((i) =>
    `<tr><td>${property.checklist?.[i.key] ? "☑" : "☐"}</td><td>${esc(i.label)}</td><td>${requiredKeys.has(i.key) ? "Required" : "Optional"}</td></tr>`,
  ).join("");
  const records = (property.records ?? []).map((rec) =>
    `<li>${esc(rec.date)} · ${esc(rec.type)} · ${esc(rec.source)}</li>`).join("") || "<li>None yet</li>";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>Septic Transfer Packet — ${esc(property.address)}</title>
<style>
  body{font-family:Georgia,serif;max-width:760px;margin:2.5rem auto;padding:0 1.25rem;color:#1c2420;line-height:1.55}
  h1{font-size:1.7rem;margin-bottom:.2rem} .sub{color:#5c6a63}
  table{border-collapse:collapse;width:100%;margin:1rem 0} td{border-bottom:1px solid #ddd;padding:.45rem .5rem}
  .badge{display:inline-block;padding:.15rem .6rem;border-radius:99px;background:#eef7f1;font-weight:700}
  .blockers{background:#fdf1f0;border:1px solid #efc7c2;border-radius:10px;padding:.75rem 1rem}
  footer{margin-top:2rem;color:#5c6a63;font-size:.9rem;border-top:1px solid #ddd;padding-top:1rem}
  @media print{button{display:none}}
</style></head><body>
<button onclick="window.print()">Print / save as PDF</button>
<h1>Septic Transfer Packet</h1>
<p class="sub">${esc(property.address)}, ${esc(property.city)}, WA (${esc(property.county)} County)</p>
<p><span class="badge">${r.score}% ready · ${esc(r.status)}</span> ${esc(r.inspection.label)}</p>
<p><strong>At closing:</strong> ${esc(r.closingRisk.label)} ${esc(r.closingRisk.action)}</p>
<ul>
  <li><strong>County program:</strong> ${esc(r.countyRule.program)}</li>
  <li><strong>Who can inspect:</strong> ${esc(r.countyRule.whoCanInspect)}</li>
  <li><strong>System:</strong> ${esc(property.systemType)} · Tank ${esc(property.tankGallons ?? "unknown")} gal · Installed ${esc(property.installedYear ?? "unknown")}</li>
  <li><strong>Agent:</strong> ${esc(property.agent || "—")} · <strong>Inspector:</strong> ${esc(property.inspector || "not assigned")}</li>
  <li><strong>Closing:</strong> ${esc(property.closingDate || "not set")}${r.daysToClosing !== null ? ` (${r.daysToClosing} days)` : ""}</li>
</ul>
<h2>Checklist</h2>
<table>${rows}</table>
${r.blockers.length ? `<div class="blockers"><strong>Blockers</strong><ul>${r.blockers.map((b) => `<li>${esc(b)}</li>`).join("")}</ul></div>` : "<p><strong>No blockers.</strong></p>"}
${r.warnings.length ? `<h2>Warnings</h2><ul>${r.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
<h2>Records on file</h2>
<ul>${records}</ul>
<footer>County source: <a href="${esc(r.countyRule.source)}">${esc(r.countyRule.source)}</a><br>
Demo packet generated by SepticPacket. Verify county requirements with the local health jurisdiction. Not legal advice.</footer>
</body></html>`;
}

export function validateProperty(input) {
  const errors = [];
  if (!input?.address?.trim()) errors.push("Address is required");
  if (!input?.city?.trim()) errors.push("City is required");
  if (!input?.county?.trim()) errors.push("County is required");
  if (input?.closingDate && !toDate(input.closingDate)) errors.push("Closing date is invalid");
  if (input?.lastInspection && !toDate(input.lastInspection)) errors.push("Last inspection date is invalid");
  return errors;
}
