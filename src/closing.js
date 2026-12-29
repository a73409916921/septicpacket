// Closing-date inspection risk for SepticPacket.
//
// The escrow surprise this catches: an inspection that is valid *today* but
// expires *before closing* (e.g. Pierce's 6-month report window vs a long
// escrow). Reuses the sourced county validity windows in counties.js — it
// adds no new legal claims. Where a county publishes no fixed window
// (validityMonths: null), the state is "unknown-validity", never a
// fabricated expiry. Not legal advice; verify with the local health
// jurisdiction.
import { countyRule, validityMonthsFor } from "./counties.js";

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
const iso = (d) => (d ? d.toISOString().slice(0, 10) : null);
function addMonths(date, months) {
  const d = toDate(date);
  if (!d) return null;
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(d.getUTCDate(), lastDay)));
}
function addDays(date, days) {
  const d = toDate(date);
  return d ? new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + days)) : null;
}
function daysBetween(from, to) {
  const a = toDate(from); const b = toDate(to);
  if (!a || !b) return null;
  return Math.round((Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate()) -
    Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate())) / 86400000);
}
function nonNegInt(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

/**
 * Will the transfer inspection still be valid on the closing date?
 * opts.bufferDays (default 14): margin at closing below which it's "tight".
 * opts.leadDays (default 21): assumed inspector/county lead time used for
 * the reorder-by date when a fresh inspection is needed. Both are planning
 * assumptions, not county rules.
 */
export function closingRisk(property, today = new Date(), opts = {}) {
  const bufferDays = nonNegInt(opts.bufferDays, 14);
  const leadDays = nonNegInt(opts.leadDays, 21);
  const rule = countyRule(property?.county);
  const validityMonths = validityMonthsFor(rule, property);
  const closing = toDate(property?.closingDate);
  const last = toDate(property?.lastInspection);
  const base = {
    county: rule.county, validityMonths: validityMonths ?? null,
    closingDate: iso(closing), lastInspection: iso(last),
    expiresOn: null, daysToClosing: closing ? daysBetween(today, closing) : null,
    daysValidAtClosing: null, slipToleranceDays: null,
    earliestSafeInspectionDate: null, reorderByDate: null,
    bufferDays, leadDays,
  };

  if (!closing) {
    return { ...base, state: "no-closing-date",
      label: "No closing date set — cannot check inspection validity at closing",
      action: "Set a closing date to check whether the inspection survives escrow." };
  }
  // A fresh inspection must be no older than the window at closing, and
  // ordered leadDays before closing to leave room for county review.
  if (validityMonths != null) base.earliestSafeInspectionDate = iso(addMonths(closing, -validityMonths));
  base.reorderByDate = iso(addDays(closing, -leadDays));

  if (!last) {
    return { ...base, state: "missing-inspection",
      label: `No transfer inspection on file; closing ${base.closingDate}`,
      action: `Order the inspection by ${base.reorderByDate} (${leadDays}d lead before closing)` +
        (base.earliestSafeInspectionDate ? `; it must be dated on/after ${base.earliestSafeInspectionDate} to stay valid at closing.` : ".") };
  }
  if (validityMonths == null) {
    return { ...base, state: "unknown-validity",
      label: `${rule.county} publishes no fixed validity window — validity at closing (${base.closingDate}) cannot be computed`,
      action: "Verify currency with the local health jurisdiction; do not assume the report survives to closing." };
  }

  const expiresOn = addMonths(last, validityMonths);
  const daysValidAtClosing = daysBetween(closing, expiresOn);
  const filled = { ...base, expiresOn: iso(expiresOn), daysValidAtClosing, slipToleranceDays: daysValidAtClosing };

  if (daysBetween(today, expiresOn) < 0) {
    return { ...filled, state: "expired",
      label: `Inspection already expired ${iso(expiresOn)} (${rule.county} ${validityMonths}-month window); closing ${base.closingDate}`,
      action: `Order a fresh inspection by ${base.reorderByDate}; dated on/after ${base.earliestSafeInspectionDate} to be valid at closing.` };
  }
  if (daysValidAtClosing < 0) {
    return { ...filled, state: "expires-before-closing",
      label: `Inspection is valid today but expires ${iso(expiresOn)}, ${Math.abs(daysValidAtClosing)}d before closing ${base.closingDate} (${rule.county} ${validityMonths}-month window)`,
      action: `Re-inspect: order by ${base.reorderByDate}, inspection dated on/after ${base.earliestSafeInspectionDate}.` };
  }
  if (daysValidAtClosing <= bufferDays) {
    return { ...filled, state: "tight-at-closing",
      label: `Inspection expires ${iso(expiresOn)}, only ${daysValidAtClosing}d after closing ${base.closingDate} — a closing slip over ${daysValidAtClosing}d kills it`,
      action: `Protect the closing date or re-inspect (order by ${base.reorderByDate}) if escrow may slip.` };
  }
  return { ...filled, state: "safe",
    label: `Inspection valid at closing with ${daysValidAtClosing}d to spare (expires ${iso(expiresOn)})`,
    action: "No re-inspection needed for this closing date." };
}

const SEVERITY = {
  "expired": 0, "expires-before-closing": 1, "missing-inspection": 2,
  "tight-at-closing": 3, "unknown-validity": 4, "no-closing-date": 5, "safe": 6,
};

/** Worst-first closing risk across a portfolio (brokerage/agent view). */
export function portfolioClosingRisk(properties, today = new Date(), opts = {}) {
  return (properties ?? [])
    .map((p) => ({
      id: p.id ?? null, address: p.address ?? null, city: p.city ?? null,
      county: p.county ?? null, closingDate: p.closingDate ?? null,
      risk: closingRisk(p, today, opts),
    }))
    .sort((a, b) =>
      (SEVERITY[a.risk.state] - SEVERITY[b.risk.state]) ||
      ((a.risk.daysValidAtClosing ?? 1e9) - (b.risk.daysValidAtClosing ?? 1e9)) ||
      String(a.closingDate ?? "9999").localeCompare(String(b.closingDate ?? "9999")));
}

/**
 * Portfolio closing-slip simulation: if every closing slips by N days,
 * which inspections break? Recomputes closingRisk with each closingDate
 * shifted; reports per-scenario state counts and the properties that get
 * strictly worse ("newly exposed" = was safe/tight, now expires before
 * the slipped closing). Slip amounts are planning scenarios, not county
 * rules; unknown-validity/no-closing-date properties never fabricate a
 * transition. Read-only — stored closing dates are not changed.
 */
export function slipSimulation(properties, today = new Date(), opts = {}) {
  const raw = Array.isArray(opts.slipDays) ? opts.slipDays : [7, 14, 30];
  const slips = [...new Set(raw.map((n) => nonNegInt(n, -1)).filter((n) => n >= 0 && n <= 365))]
    .sort((a, b) => a - b);
  const list = properties ?? [];
  const baseline = list.map((p) => closingRisk(p, today, opts));
  const countStates = (risks) => {
    const counts = {};
    for (const r of risks) counts[r.state] = (counts[r.state] ?? 0) + 1;
    return counts;
  };
  const scenarios = slips.map((slipDays) => {
    const worsened = [];
    const risks = list.map((p, i) => {
      const closing = toDate(p?.closingDate);
      const shifted = closing
        ? { ...p, closingDate: iso(addDays(iso(closing), slipDays)) }
        : p;
      const risk = closingRisk(shifted, today, opts);
      if (SEVERITY[risk.state] < SEVERITY[baseline[i].state]) {
        worsened.push({
          id: p.id ?? null, address: p.address ?? null, county: p.county ?? null,
          from: baseline[i].state, to: risk.state,
          closingDate: p.closingDate ?? null, slippedClosingDate: risk.closingDate,
          expiresOn: risk.expiresOn, daysValidAtClosing: risk.daysValidAtClosing,
        });
      }
      return risk;
    });
    const newlyExposed = worsened.filter((w) => w.to === "expires-before-closing");
    return {
      slipDays, counts: countStates(risks), worsened, newlyExposed,
      verdict: newlyExposed.length
        ? `A ${slipDays}d slip kills ${newlyExposed.length} inspection(s) that are valid at the current closing date: ${newlyExposed.map((w) => w.address).join(", ")}.`
        : worsened.length
          ? `A ${slipDays}d slip tightens ${worsened.length} closing(s) but expires none.`
          : `A ${slipDays}d slip breaks nothing in this portfolio.`,
    };
  });
  return {
    asOf: iso(toDate(today) ?? new Date()),
    total: list.length,
    baseline: { counts: countStates(baseline) },
    scenarios,
    note: "Scenarios shift every closing date; stored dates unchanged. Buffer/lead are planning assumptions. Pricing/WTP hypothesis only; no customer evidence. Not legal advice.",
  };
}

/**
 * Inspection-date window for a fresh transfer inspection: the date range
 * in which a new inspection must fall to still be valid at closing
 * [closing - validityMonths, closing], plus the order-by date implied by
 * the lead-time planning assumption. Catches two scheduling traps
 * closingRisk alone does not name: inspecting too EARLY (before the
 * window opens, so the fresh report itself expires before closing) and
 * ordering too LATE (today already past order-by, so the assumed lead
 * time no longer fits before closing). Unknown-validity counties get no
 * fabricated window start. Not legal advice.
 */
export function inspectionWindow(property, today = new Date(), opts = {}) {
  const risk = closingRisk(property, today, opts);
  const base = {
    county: risk.county, validityMonths: risk.validityMonths,
    closingDate: risk.closingDate, closingRiskState: risk.state,
    windowStart: risk.earliestSafeInspectionDate, windowEnd: risk.closingDate,
    orderByDate: risk.reorderByDate, bufferDays: risk.bufferDays, leadDays: risk.leadDays,
    windowDays: null, daysUntilWindowOpens: null, daysUntilOrderBy: null,
    needed: risk.state === "safe" ? false
      : ["missing-inspection", "expired", "expires-before-closing", "tight-at-closing"].includes(risk.state) ? true
      : null,
  };
  if (!risk.closingDate) {
    return { ...base, state: "no-closing-date",
      label: "No closing date set — no inspection window can be computed",
      action: "Set a closing date first." };
  }
  base.daysUntilOrderBy = daysBetween(today, risk.reorderByDate);
  if (risk.validityMonths == null) {
    return { ...base, state: "unknown-validity",
      label: `${risk.county} publishes no fixed validity window — earliest safe inspection date cannot be computed; order by ${risk.reorderByDate} under the ${risk.leadDays}d lead assumption`,
      action: "Verify currency/window with the local health jurisdiction before scheduling." };
  }
  base.windowDays = daysBetween(base.windowStart, base.windowEnd);
  base.daysUntilWindowOpens = daysBetween(today, base.windowStart);
  if (daysBetween(today, risk.closingDate) < 0) {
    return { ...base, state: "closing-passed",
      label: `Closing ${risk.closingDate} has passed; inspection window ${base.windowStart}..${base.windowEnd} is closed`,
      action: "Confirm whether the transfer closed; if it slipped, set the new closing date and recompute." };
  }
  if (base.needed === false) {
    return { ...base, state: "not-needed",
      label: `Existing inspection is safe at closing; a fresh one would only need to fall in ${base.windowStart}..${base.windowEnd}`,
      action: "No re-inspection needed for this closing date." };
  }
  if (base.daysUntilOrderBy < 0) {
    return { ...base, state: "order-by-passed",
      label: `Order-by ${risk.reorderByDate} (${risk.leadDays}d lead assumption) is ${Math.abs(base.daysUntilOrderBy)}d past; inspection must still be dated ${base.windowStart}..${base.windowEnd}`,
      action: "Order now and ask for expedited scheduling/county review; the assumed lead time no longer fits before closing." };
  }
  if (base.daysUntilWindowOpens > 0) {
    return { ...base, state: "not-yet-open",
      label: `Inspection window opens ${base.windowStart} (in ${base.daysUntilWindowOpens}d); inspecting before then expires before closing ${risk.closingDate}. Order by ${risk.reorderByDate}.`,
      action: `Book now for an inspection date on/after ${base.windowStart}; do not pull it earlier.` };
  }
  return { ...base, state: "open",
    label: `Inspection window is open (${base.windowStart}..${base.windowEnd}); order by ${risk.reorderByDate} (${base.daysUntilOrderBy}d left under the ${risk.leadDays}d lead assumption)`,
    action: `Order by ${risk.reorderByDate}; any inspection date in the window stays valid at closing.` };
}
