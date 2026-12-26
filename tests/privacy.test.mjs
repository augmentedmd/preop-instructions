import { test } from "node:test";
import assert from "node:assert/strict";
import { identifierRisk } from "../assets/js/meds/privacy.js";

test("ordinary medication lines are allowed", () => {
  for (const s of ["Eliquis 5 mg BID", "RXCUI: 1364447", "NDC: 00003-0894-21", "Synjardy XR 25/1000 mg", "insulin glargine 30 units qhs"]) {
    assert.equal(identifierRisk(s, "Jordan Testperson"), null, s);
  }
});

test("lines that look like they carry patient identifiers are blocked", () => {
  assert.match(identifierRisk("Eliquis 5 mg - Jordan", "Jordan Testperson"), /patient's name/);
  assert.match(identifierRisk("MRN 1234567 Eliquis"), /label/);
  assert.match(identifierRisk("Eliquis DOB 01/02/1950"), /label|date/);
  assert.match(identifierRisk("Eliquis started 3/4/2026"), /date/);
  assert.match(identifierRisk("Eliquis 12345678"), /long number/);
  assert.match(identifierRisk("Eliquis jt@example.com"), /email/);
});

test("name matching uses whole words only", () => {
  assert.equal(identifierRisk("warfarin 5 mg", "Ward"), null);
});
