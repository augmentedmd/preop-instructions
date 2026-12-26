import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeText, parseMedication, extractIdentifiers, ndcTo11 } from "../assets/js/meds/normalize.js";

test("normalizeText handles case, trademark symbols, Unicode dashes, and whitespace", () => {
  assert.equal(normalizeText("Ozempic™  1 mg"), "ozempic 1 mg");
  assert.equal(normalizeText("Synjardy® XR"), "synjardy xr");
  assert.equal(normalizeText("Hyzaar 50\u201312.5"), "hyzaar 50-12.5");
  assert.equal(normalizeText("\uFF25liquis"), "eliquis");
});

test("parseMedication keeps strength, route, frequency, release, and devices", () => {
  const p = parseMedication("Synjardy® XR 12.5/1000 mg tablet PO BID");
  assert.equal(p.searchName, "synjardy xr");
  assert.equal(p.coreName, "synjardy");
  assert.deepEqual(p.strengths, [{ value: "12.5/1000", unit: "mg" }]);
  assert.equal(p.route, "oral");
  assert.equal(p.frequency, "twice daily");
  assert.equal(p.release, "extended release");

  const l = parseMedication("Lantus SoloStar 20 units subcut at bedtime");
  assert.equal(l.searchName, "lantus");
  assert.equal(l.route, "subcutaneous");
  assert.deepEqual(l.devices, ["solostar"]);

  assert.equal(parseMedication("oxycodone 5 mg q6h prn pain").prn, true);
});

test("hyphenated combination strengths are one strength", () => {
  const p = parseMedication("Hyzaar 50-12.5 mg daily");
  assert.deepEqual(p.strengths, [{ value: "50/12.5", unit: "mg" }]);
  assert.equal(p.searchName, "hyzaar");
});

test("abbreviations expand and combination ingredients split", () => {
  const p = parseMedication("losartan-HCTZ 50-12.5");
  assert.deepEqual(p.components, ["losartan", "hydrochlorothiazide"]);
  assert.equal(parseMedication("empagliflozin and metformin").components.length, 2);
});

test("structured identifiers are extracted and NDCs converted to 11 digits", () => {
  assert.deepEqual(extractIdentifiers("RXCUI: 1364447"), { rxcui: "1364447", ndc: null, text: "" });
  assert.deepEqual(extractIdentifiers("NDC 0003-0894-21 Eliquis"), { rxcui: null, ndc: "0003-0894-21", text: "Eliquis" });
  assert.equal(ndcTo11("0003-0894-21"), "00003089421");
  assert.equal(ndcTo11("12345-678-90"), "12345067890");
  assert.equal(ndcTo11("12345-6789-0"), "12345678900");
  assert.equal(ndcTo11("00003089421"), "00003089421");
  assert.equal(ndcTo11("123"), null);
});
