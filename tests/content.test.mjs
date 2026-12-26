import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

function load(file) {
  const ctx = { window: {} };
  vm.runInNewContext(readFileSync(new URL("../assets/js/" + file, import.meta.url), "utf8"), ctx);
  return ctx.window;
}

// Round-trip through JSON so arrays compare as this realm's arrays.
const DATA = JSON.parse(JSON.stringify(load("procedures.js").PREOP_DATA));
const CLINIC = JSON.parse(JSON.stringify(load("clinic-config.js").PREOP_CLINIC));

test("the packet has no post-operative or emergency room content", () => {
  for (const key of ["afterAnesthesia", "callAfter", "er"]) assert.equal(DATA.shared[key], undefined, "shared." + key);
  for (const p of DATA.procedures) {
    for (const key of ["after", "callAfter", "er"]) assert.equal(p[key], undefined, p.slug + "." + key);
  }
  const text = JSON.stringify(DATA);
  assert.doesNotMatch(text, /911|emergency room/i);
  assert.match(DATA.shared.discharge, /provided|given/);
});

test("robotic prostatectomy points to the attached post-op document", () => {
  const attached = DATA.procedures.filter((p) => p.postopAttachment).map((p) => p.slug);
  assert.deepEqual(attached, ["robotic-prostatectomy"]);
  assert.match(DATA.shared.dischargeAttached, /attached/);
});

test("where to report offers only the two facilities", () => {
  assert.deepEqual(CLINIC.facilities.map((f) => f.name), ["Mount Sinai South Nassau", "Peakpoint Central Nassau Surgery Center"]);
  assert.equal(CLINIC.surgeonName, "Michael A. Gorin, M.D.");
});

test("selectable options have unique ids", () => {
  for (const key of ["clearances", "tests", "removalPlaces", "postopMeds"]) {
    const ids = DATA.shared[key].map((x) => x.id);
    assert.equal(new Set(ids).size, ids.length, key);
  }
  const flomax = DATA.shared.postopMeds.find((m) => m.id === "flomax");
  assert.match(flomax.name, /0\.4 mg/);
  assert.match(flomax.directions, /until your stent is removed/);
  assert.match(DATA.shared.postopMeds.find((m) => m.id === "pyridium").name, /100 mg/);
});
