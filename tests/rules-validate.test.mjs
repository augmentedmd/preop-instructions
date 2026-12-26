import { test } from "node:test";
import assert from "node:assert/strict";
import { library } from "./helpers.mjs";
import { validateLibrary } from "../assets/js/meds/rules-validate.js";

test("the shipped library validates with no errors", () => {
  const r = validateLibrary(library());
  assert.deepEqual(r.errors, []);
});

function broken(mutate) {
  const lib = library();
  mutate(lib);
  return validateLibrary(lib).errors.join("\n");
}
const rule = (lib, id) => lib.rules.find((r) => r.id === id);

test("detects invalid, contradictory, and duplicate rules", () => {
  assert.match(broken((l) => l.rules.push({ ...rule(l, "apixaban") })), /duplicate id/);
  assert.match(broken((l) => { rule(l, "apixaban").action = "pause"; }), /unknown action pause/);
  assert.match(broken((l) => { delete rule(l, "apixaban").hold_days; }), /hold rule has no hold_days/);
  assert.match(broken((l) => { rule(l, "apixaban").hold_hours = 48; }), /more than one timing field/);
  assert.match(broken((l) => { const r = rule(l, "lisinopril"); r.hold_comparator = ">"; }), /hold_comparator without hold_days/);
  assert.match(broken((l) => { delete rule(l, "aspirin").conditional_key; }), /conditional rule without conditional_key/);
  assert.match(broken((l) => { rule(l, "aspirin").conditional_key = "aspirin_mood"; }), /not in conditional_keys/);
  assert.match(broken((l) => { rule(l, "insulin_glargine").dose_percent_range = [90, 60]; }), /dose_percent_range/);
  assert.match(broken((l) => { rule(l, "apixaban").hold_days = -2; }), /hold_days must be positive/);
  assert.match(broken((l) => { rule(l, "tirzepatide").fasting.clear_liquids_only_hours = 4; }), /shorter than strict NPO/);
  assert.match(broken((l) => { rule(l, "apixaban").source = "internet"; }), /not in source_definitions/);
  assert.match(broken((l) => { rule(l, "apixaban").regex = "(?<![a-z])zzz(?![a-z])"; }), /does not match its own alias/);
  assert.match(broken((l) => { rule(l, "apixaban").regex = "(unclosed"; }), /does not compile/);
  assert.match(broken((l) => { l.combination_products[0].component_rule_ids.push("nope"); }), /unknown component rule nope/);
  assert.match(broken((l) => { l.precedence.insulin_nph = ["insulin_premixed"]; }), /circular precedence/);
  assert.match(broken((l) => { l.timing_conventions.hold_days_includes_procedure_day = "sometimes"; }), /must be true, false, or null/);
  assert.match(broken((l) => { l.library_version = "1.2.0"; }), /newest entry is 1\.1\.0 but library_version is 1\.2\.0/);
});

test("reports duplicate aliases as warnings", () => {
  assert.deepEqual(validateLibrary(library()).warnings, []);
  const lib = library();
  rule(lib, "oxycodone").brand_names.push("Percodan");
  assert.ok(validateLibrary(lib).warnings.some((w) => /"percodan" is listed by/.test(w)));
});

test("Percodan is matched only as the aspirin + oxycodone combination", () => {
  const lib = library();
  assert.ok(!rule(lib, "oxycodone").brand_names.includes("Percodan"));
  assert.deepEqual(lib.combination_products.find((c) => c.id === "percodan").component_rule_ids, ["aspirin", "oxycodone"]);
});

test("the JSON schema documents every field the library uses and its required fields are present", async () => {
  const { readFile } = await import("node:fs/promises");
  const schema = JSON.parse(await readFile(new URL("../rules/preoperative_medication_rules.schema.json", import.meta.url), "utf8"));
  const lib = library();
  const check = (obj, def, where) => {
    for (const k of Object.keys(obj)) assert.ok(k in def.properties, where + ": " + k + " is not in the schema");
    for (const k of def.required || []) assert.ok(k in obj, where + ": missing " + k);
    for (const [k, p] of Object.entries(def.properties)) {
      if (p.enum && k in obj) assert.ok(p.enum.includes(obj[k]), where + ": " + k + "=" + obj[k]);
    }
  };
  check(lib, schema, "library");
  for (const r of lib.rules) check(r, schema.$defs.rule, r.id);
  for (const c of lib.combination_products) check(c, schema.$defs.combination, c.id);
});
