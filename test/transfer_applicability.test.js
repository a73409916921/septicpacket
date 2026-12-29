import test from "node:test";
import assert from "node:assert/strict";
import { transferApplicability, readiness, packetSummary } from "../src/logic.js";
const today = new Date(Date.UTC(2026,11,29));
test("pre-2027 county-now vs statewide-later", () => {
  const a = transferApplicability({county:"Pierce", closingDate:"2027-01-15", systemType:"gravity"}, today);
  assert.equal(a.state,"county-now-state-later"); assert.equal(a.recordsDutyNow,true);
  const b = transferApplicability({county:"Yakima", closingDate:"2027-01-15", systemType:"gravity"}, today);
  assert.equal(b.state,"state-not-yet");
});
test("on/after 2027-02-01 state applies, waiver + proprietary flags", () => {
  const a = transferApplicability({county:"Yakima", closingDate:"2027-02-01", systemType:"proprietary ATU"}, today);
  assert.equal(a.state,"state-applies"); assert.equal(a.waiverPossible,true);
  assert.equal(a.proprietaryInspectionApplies,true); assert.match(a.source,/app\.leg\.wa\.gov/);
});
test("unknown/invalid date never fabricated", () => {
  assert.equal(transferApplicability({county:"King", closingDate:"2027-02-30"}, today).state,"unknown-date");
  assert.equal(transferApplicability({county:"King"}, today).transferDate,null);
});
test("readiness + packet carry applicability", () => {
  const p={address:"1 A St",city:"Tacoma",county:"Pierce",systemType:"gravity",closingDate:"2027-03-01",checklist:{},records:[]};
  assert.equal(readiness(p,today).transferApplicability.state,"state-applies");
  assert.match(packetSummary(p,today),/2027 statewide rule:/);
});
