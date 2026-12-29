// Seed/demo data. Dates are generated relative to "today" so the demo
// always shows a realistic mix of ready / blocked / expiring packets.

function isoOffset(today, days) {
  const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + days));
  return d.toISOString().slice(0, 10);
}

export function makeSeed(today = new Date()) {
  return [
    {
      id: "prop-king-1",
      address: "14208 228th Ave NE",
      city: "Woodinville",
      county: "King",
      systemType: "Gravity, 3-bedroom",
      tankGallons: 1250,
      installedYear: 1998,
      agent: "Maya Chen (demo)",
      inspector: "Cascade O&M (demo)",
      closingDate: isoOffset(today, 21),
      lastInspection: isoOffset(today, -40),
      checklist: {
        inspectionReport: true, maintenanceRecords: true, sellerDisclosure: true,
        countySubmission: true, pumpingRecord: true, asBuilt: true, proprietaryInspection: false,
      },
      records: [
        { date: isoOffset(today, -40), type: "Transfer inspection — pass", source: "Cascade O&M" },
        { date: isoOffset(today, -210), type: "Pumping, 1,100 gal", source: "Northwest Septic" },
        { date: isoOffset(today, -900), type: "Effluent filter replaced", source: "Cascade O&M" },
      ],
    },
    {
      id: "prop-sno-1",
      address: "8814 171st St SE",
      city: "Snohomish",
      county: "Snohomish",
      systemType: "Pressure distribution",
      tankGallons: 1500,
      installedYear: 2007,
      agent: "Jordan Blake (demo)",
      inspector: "",
      closingDate: isoOffset(today, 12),
      lastInspection: null,
      checklist: {
        inspectionReport: false, maintenanceRecords: false, sellerDisclosure: true,
        countySubmission: false, pumpingRecord: true, asBuilt: false, proprietaryInspection: false,
      },
      records: [
        { date: isoOffset(today, -640), type: "Pumping, 1,300 gal", source: "Snohomish Pumping Co." },
      ],
    },
    {
      id: "prop-pierce-1",
      address: "30912 78th Ave E",
      city: "Graham",
      county: "Pierce",
      systemType: "Proprietary treatment (ATU)",
      tankGallons: 1000,
      installedYear: 2016,
      agent: "Priya Nair (demo)",
      inspector: "South Sound OSS (demo)",
      closingDate: isoOffset(today, 38),
      lastInspection: isoOffset(today, -330),
      checklist: {
        inspectionReport: true, maintenanceRecords: true, sellerDisclosure: false,
        countySubmission: false, pumpingRecord: false, asBuilt: true, proprietaryInspection: false,
      },
      records: [
        { date: isoOffset(today, -330), type: "O&M inspection — minor deficiency corrected", source: "South Sound OSS" },
        { date: isoOffset(today, -120), type: "ATU service visit", source: "Manufacturer rep" },
      ],
    },
    {
      id: "prop-kitsap-1",
      address: "11235 NE Mountain View Rd",
      city: "Kingston",
      county: "Kitsap",
      systemType: "Gravity, 4-bedroom",
      tankGallons: 1500,
      installedYear: 1989,
      agent: "Maya Chen (demo)",
      inspector: "Peninsula Septic (demo)",
      closingDate: isoOffset(today, 55),
      lastInspection: isoOffset(today, -400),
      checklist: {
        inspectionReport: true, maintenanceRecords: false, sellerDisclosure: true,
        countySubmission: false, pumpingRecord: false, asBuilt: false, proprietaryInspection: false,
      },
      records: [
        { date: isoOffset(today, -400), type: "Property conveyance inspection — pass (Kitsap standard-system report, 3-year validity)", source: "Peninsula Septic" },
      ],
    },
  ];
}
