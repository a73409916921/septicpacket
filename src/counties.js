// WA county septic-at-sale rules (demo database).
// Each entry: what the sale triggers, who may inspect, inspection validity,
// which checklist items this county treats as required, and the source.
// validityMonths: null = no fixed window published (do not invent one).
// This is a demo snapshot checked 2026-12-20 — verify with the local health
// jurisdiction before relying on it. Not legal advice.

export const STATEWIDE = {
  county: "Washington (statewide floor)",
  program: "Property transfer inspection, WAC 246-272A-0270(1)(k)",
  inForce: "Records-to-buyer duty now; transfer inspection from 2027-02-01",
  whoCanInspect: "Third-party inspector authorized by the local health officer",
  validityMonths: null,
  validityNote: "State rule does not specify a validity window; county rules govern.",
  requiredKeys: ["inspectionReport", "maintenanceRecords", "sellerDisclosure", "countySubmission"],
  notes: "Health officer may waive the transfer inspection where records show compliance and a prior authorized inspection. Proprietary products inspected per manufacturer from 2027-02-01.",
  source: "https://app.leg.wa.gov/wac/default.aspx?cite=246-272A-0270",
};

export const COUNTY_RULES = [
  {
    county: "King",
    program: "Time-of-sale OSS inspection (Board of Health Title 13, §13.60.030)",
    inForce: "Now",
    whoCanInspect: "Licensed On-site System Maintainer (OSM) only",
    validityMonths: 12,
    validityNote: "Valid 12 months if property has not transferred since (was 6 months before 2025-04-01). County reviews report within ~10 business days.",
    requiredKeys: ["inspectionReport", "maintenanceRecords", "sellerDisclosure", "countySubmission", "asBuilt"],
    notes: "Record drawing/site sketch needed if no accurate drawing on file; Notice of O&M Requirements recorded on title if not already. Waivers for recent routine OSM report etc.",
    source: "https://cdn.kingcounty.gov/-/media/king-county/depts/dph/documents/health-safety/environmental-health/oss/oss-maintainer-performance-expectations.pdf?rev=5f4436c47c944427b0f5c991f14b8c83&",
  },
  {
    county: "Snohomish",
    program: "Report of Property Transfer (RPT)",
    inForce: "Sales closing on/after 2026-11-01",
    whoCanInspect: "Health Department–certified septic contractor",
    validityMonths: 12,
    validityNote: "Inspection within past 12 months; reviewed RPT valid 12 months from issuance. RPT review fee $245 (2026–27).",
    requiredKeys: ["inspectionReport", "maintenanceRecords", "sellerDisclosure", "countySubmission", "asBuilt"],
    notes: "Pumping only if inspection recommends it. As-built on file or contractor site plan. Systems installed within past 12 months exempt.",
    source: "https://www.snohd.org/1872/Property-Transfer",
  },
  {
    county: "Pierce",
    program: "Report of System Status (RSS), TPCHD Environmental Health Code ch. 2",
    inForce: "Now (before sale can close)",
    whoCanInspect: "TPCHD-certified septic service company (O&M inspection + pumping)",
    validityMonths: 6,
    validityNote: "Contractor inspection report accepted for 6 months before RSS application; issued RSS reported valid 12 months. TPCHD aims to complete RSS in ≤10 business days; ~5,000 RSS/year.",
    requiredKeys: ["inspectionReport", "maintenanceRecords", "sellerDisclosure", "countySubmission", "pumpingRecord"],
    notes: "Health department reviews application and visits property (drainfield/reserve). 90-day conditional RSS path exists for unresolved deficiencies.",
    source: "https://tpchd.org/blog/its-easier-than-ever-to-get-your-septic-system-inspected/",
  },
  {
    county: "Kitsap",
    program: "Property Conveyance Inspection (PCI), Ordinance 2025A-01 §13.D",
    inForce: "Now (before final sale)",
    whoCanInspect: "Kitsap Public Health District inspector (records review + site visit); maintenance by district-certified professionals",
    validityMonths: 36,
    alternativeValidityMonths: 12,
    validityNote: "PCI report reported valid 3 years (standard system) / 1 year (alternative system); report within ~7 business days. 1,743 PCIs in 2025, 27% significant deficiencies.",
    requiredKeys: ["inspectionReport", "maintenanceRecords", "sellerDisclosure", "countySubmission", "asBuilt"],
    notes: "Record drawing required for PCI; create one if none on file. District does not block the sale; deficiencies are disclosed/corrected.",
    source: "https://www.kitsappublichealth.org/dwos/selling",
  },
  {
    county: "Thurston",
    program: "Time of Transfer Evaluation Report",
    inForce: "Since 2010-09-01 (before sale/transfer)",
    whoCanInspect: "Thurston County certified pumper, monitoring specialist, or installer",
    validityMonths: 12,
    validityNote: "Inspection and pumping each within 12 months before application; issued report valid 1 year.",
    requiredKeys: ["inspectionReport", "maintenanceRecords", "sellerDisclosure", "countySubmission", "pumpingRecord", "asBuilt"],
    notes: "Sketch required if no record drawing. Operational Certificate must be current if system requires one. Narrow exceptions (new system <12 months, foreclosure, gift/inheritance, etc.).",
    source: "https://s3.us-west-2.amazonaws.com/thurstoncountywa.gov.if-us-west-2/s3fs-public/2023-05/PHSS_EH_SEPTIC_onsite-landuse_2023_TOT-Fact-Sheet_ENG.pdf",
  },
  {
    county: "Clark",
    program: "Current Report of System Status on file (Clark County Code 24.17)",
    inForce: "Now (when property is offered for sale)",
    whoCanInspect: "Clark County Public Health certified O&M specialist",
    validityMonths: 12,
    validityNote: "Report is current if completed within 1 year of the date of sale; must be on file when offered for sale, not just by closing.",
    requiredKeys: ["inspectionReport", "maintenanceRecords", "sellerDisclosure", "countySubmission"],
    notes: "Routine cadence: gravity 3 yrs, pressure distribution 2 yrs (DOH waiver), alternative/food systems annually.",
    source: "https://clark.wa.gov/public-health/property-owners",
  },
  {
    county: "Whatcom",
    program: "Report of System Status (ROSS) on file (WCC 24.05)",
    inForce: "Now (when property is offered for sale)",
    whoCanInspect: "County-licensed O&M Specialist (homeowner may not self-evaluate for a sale/transfer)",
    validityMonths: null,
    validityNote: "No fixed sale-report validity published; currency follows routine cycle (gravity 3 yrs, other systems annually).",
    requiredKeys: ["inspectionReport", "maintenanceRecords", "sellerDisclosure", "countySubmission"],
    notes: "Trigger is listing/offer for sale. Records searchable by parcel.",
    source: "https://doh.wa.gov/sites/default/files/legacy/Documents/Pubs//337-WhatcomLMP.pdf",
  },
];

export function countyRule(county) {
  if (!county) return STATEWIDE;
  const found = COUNTY_RULES.find(
    (r) => r.county.toLowerCase() === String(county).trim().toLowerCase(),
  );
  return found ?? STATEWIDE;
}

export function validityMonthsFor(rule, property) {
  if (!rule) return null;
  const alt = /proprietary|alternative|atu|advan|glendon|mound|sand filter/i.test(property?.systemType ?? "");
  if (alt && rule.alternativeValidityMonths) return rule.alternativeValidityMonths;
  return rule.validityMonths;
}
