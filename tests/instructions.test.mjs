import { test } from "node:test";
import assert from "node:assert/strict";
import { setup, offlineFetch, library, SURGERY } from "./helpers.mjs";
import { buildPatientInstructions, defaultText, displayName, ASK_PRESCRIBER } from "../assets/js/meds/instructions.js";

const { identifier, engine } = setup({ fetch: offlineFetch() });
const ctx = { surgery: SURGERY };

async function plan(items) {
  const entries = [];
  for (const [text, attrs = {}, decision = { text: null }] of items) {
    const ev = engine.evaluate(await identifier.identify({ text }), attrs, ctx);
    entries.push({ ev, decision: { ...decision, attrs } });
  }
  return buildPatientInstructions(entries, SURGERY);
}

// Identified by RxNorm, but no rule in the library applies.
const NO_RULE = { key: "atorvastatin", normalized: "atorvastatin 40 mg", original: "atorvastatin 40 mg", status: "identified_no_rule", ruleIds: [], reviewReasons: [], genericNames: ["atorvastatin"] };

const flat = (p) => p.timeline.map((s) => s.label + ": " + s.items.map((i) => i.text).join(" | "));

test("the timeline is chronological and uses generic (brand) names", async () => {
  const p = await plan([["metformin 1000 mg"], ["Ozempic 1 mg weekly"], ["fish oil 1000 mg"], ["warfarin 5 mg"], ["Hyzaar 50/12.5"]]);
  const labels = p.timeline.map((s) => s.label);
  assert.deepEqual(labels, ["14 days before surgery", "8 days before surgery", "5 days before surgery", "Day before surgery", "Morning of surgery"]);
  const text = flat(p).join("\n");
  assert.match(text, /Stop semaglutide injection \(Ozempic\)\. Take your last dose no later than Tuesday, February 23\./);
  assert.match(text, /Stop warfarin\. Skip your last 5 daily doses before surgery: take your last dose on Friday, February 26\./);
  assert.match(text, /Stop all vitamins, herbal products, and dietary supplements, including fish oil\./);
  assert.match(text, /Do not take metformin on the morning of surgery\./);
  assert.match(text, /Last dose no later than Wed, Mar 3, 7:30 AM/);
});

test("labs, GLP-1 fasting, and insulin have their own sections", async () => {
  const p = await plan([["warfarin 5 mg"], ["Mounjaro 5 mg"], ["insulin glargine 30 units", { basalPercent: 80, basalUnits: 30 }], ["insulin lispro sliding scale"]]);
  assert.match(p.labs[0].text, /^INR blood test between Wed, Mar 3, 7:30 AM and surgery\. The result must be below 1\.5/);
  assert.ok(p.labs.some((l) => /blood sugar will be checked/.test(l.text)));
  assert.match(p.fasting.text[0], /Clear liquids only starting before Wed, Mar 3, 3:30 PM \(more than 16 hours before surgery\)/);
  assert.match(p.fasting.text[1], /Nothing at all by mouth starting before Wed, Mar 3, 11:30 PM/);
  assert.match(p.insulin.join ? p.insulin.map((i) => i.text).join(" ") : "", /take 80% of your usual dose \(24 units instead of 30 units\) of insulin glargine/);
  assert.ok(p.insulin.some((i) => /mealtime/.test(i.text)));
});

test("hold days fall before the day of surgery under the library's timing convention", async () => {
  const p = await plan([["Plavix 75 mg"], ["Eliquis 5 mg"], ["fish oil 1000 mg"]]);
  const text = flat(p).join("\n");
  assert.match(text, /5 days before surgery: Stop clopidogrel \(Plavix\)\. Take your last dose on Friday, February 26\./);
  assert.match(text, /2 days before surgery: Stop apixaban \(Eliquis\)\. Take your last dose on Monday, March 1\./);
  assert.match(text, /14 days before surgery: Stop all vitamins.*Take your last dose on Wednesday, February 17\./);
  assert.equal(p.staffFlags.length, 0);
});

test("an undefined timing convention prints the relative instruction and raises a staff flag", async () => {
  const lib = library();
  lib.timing_conventions.hold_days_includes_procedure_day = null;
  const s = setup({ fetch: offlineFetch(), lib });
  const ev = s.engine.evaluate(await s.identifier.identify({ text: "Plavix 75 mg" }), {}, ctx);
  const p = buildPatientInstructions([{ ev, decision: { text: null, attrs: {} } }], SURGERY);
  assert.match(flat(p)[0], /5 days before surgery: Stop clopidogrel \(Plavix\) 5 days before surgery\./);
  assert.match(p.staffFlags[0].text, /does not say whether the day of surgery counts/);
});

test("an entered last dose date replaces the relative instruction", async () => {
  const p = await plan([["Plavix 75 mg", {}, { text: null, lastDoseDate: "2027-02-27" }]]);
  assert.equal(flat(p)[0], "4 days before surgery: Stop clopidogrel (Plavix). Take your last dose on Saturday, February 27.");
  assert.deepEqual(p.staffFlags.map((f) => f.text), ["Last-dose date entered by clinician."]);
});

test("review and unrecognized items print the ask-your-prescriber text, never nothing", async () => {
  const p = await plan([["Soliqua 100/33"], ["aspirin 81 mg"], ["Zzqvort 10 mg"]]);
  assert.equal(p.timeline.length + p.insulin.length, 0);
  assert.equal(p.special.length, 3);
  for (const s of p.special) assert.ok(s.text.endsWith(ASK_PRESCRIBER), s.text);
  assert.ok(p.special.some((s) => s.text.startsWith("Zzqvort 10 mg: ")));
});

test("medicines that need no change do not appear", async () => {
  const p = await plan([["aspirin 81 mg", { aspirinDose: "81" }], ["oxycodone 5 mg", { opioidSchedule: "scheduled" }]]);
  const noRule = buildPatientInstructions([{ ev: engine.evaluate(NO_RULE, {}, ctx), decision: { attrs: {} } }], SURGERY);
  for (const x of [p, noRule]) assert.equal(x.timeline.length + x.insulin.length + x.special.length + x.labs.length, 0);
});

test("edited text replaces the automatic text in the same place; empty text leaves the medicine out", async () => {
  const custom = await plan([["Plavix 75 mg", {}, { text: "Stop Plavix after your Thursday dose." }]]);
  assert.equal(flat(custom)[0], "5 days before surgery: Stop Plavix after your Thursday dose.");
  const gone = await plan([["Plavix 75 mg", {}, { text: "  " }], ["Zzqvort 10 mg", {}, { text: "" }]]);
  assert.equal(gone.timeline.length + gone.special.length, 0);
  const unknown = await plan([["Zzqvort 10 mg", {}, { text: "Keep taking Zzqvort as usual." }]]);
  assert.deepEqual(unknown.special.map((s) => s.text), ["Keep taking Zzqvort as usual."]);
  const noRule = buildPatientInstructions([{ ev: engine.evaluate(NO_RULE, {}, ctx), decision: { attrs: {}, text: "Take atorvastatin the night before." } }], SURGERY);
  assert.deepEqual(noRule.special.map((s) => s.text), ["Take atorvastatin the night before."]);
});

test("the editable default text matches what prints", async () => {
  const ev = engine.evaluate(await identifier.identify({ text: "Plavix 75 mg" }), {}, ctx);
  assert.equal(defaultText(ev, { attrs: {} }, SURGERY), "Stop clopidogrel (Plavix). Take your last dose on Friday, February 26.");
  assert.equal(defaultText(engine.evaluate(NO_RULE, {}, ctx), { attrs: {} }, SURGERY), "");
});

test("generic entries are not given an arbitrary brand", async () => {
  const ev = engine.evaluate(await identifier.identify({ text: "aspirin 325 mg" }), { aspirinDose: "325" }, ctx);
  assert.equal(displayName(ev), "aspirin");
  const ev2 = engine.evaluate(await identifier.identify({ text: "Plavix 75 mg" }), {}, ctx);
  assert.equal(displayName(ev2), "clopidogrel (Plavix)");
});
