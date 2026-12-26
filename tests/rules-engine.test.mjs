import { test } from "node:test";
import assert from "node:assert/strict";
import { setup, offlineFetch, SURGERY } from "./helpers.mjs";

// Offline identification (regex library only) keeps these tests about the rules.
const { identifier, engine } = setup({ fetch: offlineFetch() });
const ctx = { surgery: SURGERY, scope: {} };
const evaluate = async (text, attrs = {}, c = ctx) => engine.evaluate(await identifier.identify({ text }), attrs, c);

test("combinations use the most restrictive ingredient when every ingredient is a hold", async () => {
  for (const [text, gov] of [["Synjardy 12.5/1000", "empagliflozin"], ["Steglujan 5/100", "ertugliflozin"], ["Hyzaar 50/12.5", "losartan"]]) {
    const ev = await evaluate(text);
    assert.equal(ev.group, "hold", text);
    assert.equal(ev.governing, gov, text);
    assert.ok(ev.components.length >= 2, text);
  }
});

test("basal insulin plus GLP-1 is not auto-held: individualized review", async () => {
  const ev = await evaluate("Soliqua 100/33");
  assert.equal(ev.group, "review");
  assert.equal(ev.governing, null);
  assert.match(ev.reviewReasons.join(" "), /Ingredients have different instructions|Combination product/);
});

test("aspirin depends on the confirmed dose", async () => {
  const unknown = await evaluate("aspirin 81 mg");
  assert.equal(unknown.group, "review");
  assert.equal(unknown.needsInput[0].key, "aspirin_strength");
  assert.equal((await evaluate("aspirin 81 mg", { aspirinDose: "81" })).group, "continue");
  const big = await evaluate("aspirin 325 mg", { aspirinDose: "325" });
  assert.equal(big.group, "dose_adjust");
  assert.equal(big.components[0].resolution.targetDoseMg, 81);
  assert.equal(big.components[0].resolution.spec.n, 7);
  assert.equal((await evaluate("aspirin 500 mg", { aspirinDose: "other" })).group, "review");
});

test("aspirin inside a fixed combination does not get the dose-reduction rule", async () => {
  const ev = await evaluate("Aggrenox 25/200", { aspirinDose: "81" });
  assert.equal(ev.group, "review");
  assert.equal(ev.components.find((c) => c.ruleId === "aspirin").resolution.action, "review");
});

test("enoxaparin follows the confirmed therapeutic regimen", async () => {
  const daily = await evaluate("enoxaparin 120 mg daily", { enoxaparinRegimen: "therapeutic_daily" });
  assert.equal(daily.group, "dose_adjust");
  assert.equal(daily.components[0].resolution.dosePercent, 50);
  const bid = await evaluate("enoxaparin 80 mg BID", { enoxaparinRegimen: "therapeutic_bid" });
  assert.equal(bid.group, "hold");
  assert.equal(bid.components[0].timing.lastDose.text, "Morning dose on Wed, Mar 3");
  assert.equal((await evaluate("enoxaparin 40 mg daily", { enoxaparinRegimen: "other" })).group, "review");
});

test("all supplements are held 14 days", async () => {
  const mvi = await evaluate("multivitamin daily");
  assert.equal(mvi.group, "hold");
  assert.equal(mvi.components[0].resolution.spec.n, 14);
  const mag = await evaluate("magnesium oxide 400 mg", { supplementIndication: "nonessential" });
  assert.equal(mag.group, "hold");
  assert.equal(mag.components[0].resolution.spec.n, 14);
  assert.equal((await evaluate("potassium chloride 20 mEq", { supplementIndication: "necessary" })).group, "review");
});

test("warfarin carries the INR requirement", async () => {
  const ev = await evaluate("warfarin 5 mg");
  assert.equal(ev.group, "hold");
  assert.deepEqual(ev.labs.map((l) => [l.test, l.operator, l.value, l.within_hours_before_surgery]), [["INR", "<", 1.5, 24]]);
});

test("GLP-1 rules carry the Mount Sinai fasting requirements", async () => {
  const ev = await evaluate("tirzepatide 5 mg weekly");
  assert.equal(ev.group, "hold");
  assert.deepEqual([ev.fasting.clear_liquids_only_hours, ev.fasting.strict_npo_hours, ev.fasting.comparator], [16, 8, ">"]);
  assert.equal(ev.components[0].timing.lastDose.date, "2027-02-23");
});

test("basal insulin is a dose adjustment within the library's range", async () => {
  const ev = await evaluate("insulin glargine 30 units");
  assert.equal(ev.group, "dose_adjust");
  assert.deepEqual(ev.components[0].resolution.dosePercentRange, [60, 80]);
});

test("renal impairment and out-of-scope conditions send matched medicines to review", async () => {
  assert.equal((await evaluate("Eliquis 5 mg", {}, { surgery: SURGERY, scope: { renalImpairment: true } })).group, "review");
  assert.equal((await evaluate("Plavix 75 mg", {}, { surgery: SURGERY, scope: { outOfScope: true } })).group, "review");
});

test("essential medicines in a record are not auto-held", async () => {
  const ev = await evaluate("metoprolol/hydrochlorothiazide 50/25");
  assert.equal(ev.group, "review");
});

test("unrecognized and no-rule medicines are never treated as cleared", async () => {
  assert.equal((await evaluate("Zzqvort 10 mg")).group, "unidentified");
  const ev = engine.evaluate({ key: "x", normalized: "levothyroxine", status: "identified_no_rule", ruleIds: [], reviewReasons: [], genericNames: ["levothyroxine"] }, {}, ctx);
  assert.equal(ev.group, "no_rule");
  assert.match(ev.notes.join(" "), /not confirmation that it is safe/);
});

test("draft (supplemental) rules are marked", async () => {
  assert.equal((await evaluate("metformin 500 mg")).draft, true);
  assert.equal((await evaluate("Eliquis 5 mg")).draft, false);
});
