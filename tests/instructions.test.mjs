import { test } from "node:test";
import assert from "node:assert/strict";
import { setup, offlineFetch, library, SURGERY } from "./helpers.mjs";
import { buildPatientInstructions, displayName } from "../assets/js/meds/instructions.js";

const { identifier, engine } = setup({ fetch: offlineFetch() });
const ctx = { surgery: SURGERY, scope: {} };

async function plan(items) {
  const entries = [];
  for (const [text, attrs = {}, decision = { status: "automated" }] of items) {
    const ev = engine.evaluate(await identifier.identify({ text }), attrs, ctx);
    entries.push({ ev, decision: { ...decision, attrs } });
  }
  return buildPatientInstructions(entries, SURGERY);
}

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
  const p = buildPatientInstructions([{ ev, decision: { status: "automated", attrs: {} } }], SURGERY);
  assert.match(flat(p)[0], /5 days before surgery: Stop clopidogrel \(Plavix\) 5 days before surgery\./);
  assert.match(p.staffFlags[0].text, /does not say whether the day of surgery counts/);
});

test("a clinician-set last dose date replaces the relative instruction", async () => {
  const p = await plan([["Plavix 75 mg", {}, { status: "approved", lastDoseDate: "2027-02-27" }]]);
  assert.equal(flat(p)[0], "4 days before surgery: Stop clopidogrel (Plavix). Take your last dose on Saturday, February 27.");
  assert.deepEqual(p.staffFlags.map((f) => f.text), ["Last-dose date entered by clinician."]);
});

test("review items print only after approval; unidentified items only as acknowledged text", async () => {
  const unapproved = await plan([["Soliqua 100/33"], ["aspirin 81 mg"], ["Zzqvort 10 mg"]]);
  assert.equal(unapproved.timeline.length + unapproved.insulin.length + unapproved.special.length, 0);
  const acked = await plan([["Zzqvort 10 mg", {}, { status: "acknowledged", override: { action: "custom", text: "Ask your prescriber.", reason: "r" } }]]);
  assert.deepEqual(acked.special.map((s) => s.text), ["Zzqvort 10 mg: Ask your prescriber."]);
});

test("medicines that need no change do not appear", async () => {
  const p = await plan([["aspirin 81 mg", { aspirinDose: "81" }], ["atorvastatin 40 mg"], ["oxycodone 5 mg", { opioidSchedule: "scheduled" }]]);
  assert.equal(p.timeline.length + p.insulin.length + p.special.length + p.labs.length, 0);
});

test("overrides: continue removes the item; custom text with a date lands in the timeline", async () => {
  const cont = await plan([["Plavix 75 mg", {}, { status: "overridden", override: { action: "continue", reason: "stent" } }]]);
  assert.equal(cont.timeline.length, 0);
  const custom = await plan([["Plavix 75 mg", {}, { status: "overridden", override: { action: "custom", text: "Take your last dose on Feb 26.", date: "2027-02-26", reason: "surgeon" } }]]);
  assert.match(flat(custom)[0], /^6 days before surgery: Clopidogrel \(Plavix\): Take your last dose on Feb 26\./);
});

test("generic entries are not given an arbitrary brand", async () => {
  const ev = engine.evaluate(await identifier.identify({ text: "aspirin 325 mg" }), { aspirinDose: "325" }, ctx);
  assert.equal(displayName(ev), "aspirin");
  const ev2 = engine.evaluate(await identifier.identify({ text: "Plavix 75 mg" }), {}, ctx);
  assert.equal(displayName(ev2), "clopidogrel (Plavix)");
});
