import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { RegexMatcher } from "../assets/js/meds/regex-matcher.js";

const library = JSON.parse(readFileSync(new URL("../rules/preoperative_medication_rules.json", import.meta.url), "utf8"));
const fixture = JSON.parse(readFileSync(new URL("./fixtures/regex-parity.json", import.meta.url), "utf8"));
const matcher = new RegexMatcher(library);

test("JavaScript matcher agrees with the Python reference on every fixture string", () => {
  const diffs = [];
  for (const c of fixture.cases) {
    const r = matcher.match(c.input);
    const got = {
      status: r.status,
      rule_ids: r.matches.map((m) => m.rule_id).sort(),
      combination_ids: r.combination_products.map((x) => x.id).sort(),
      warnings: r.warnings
    };
    const want = { status: c.status, rule_ids: c.rule_ids, combination_ids: c.combination_ids, warnings: c.warnings };
    try { assert.deepEqual(got, want); } catch (e) { diffs.push({ input: c.input, got, want }); }
  }
  assert.equal(diffs.length, 0, JSON.stringify(diffs.slice(0, 10), null, 1));
  assert.ok(fixture.cases.length > 1000);
});

test("rejects lists and empty input like the reference", () => {
  for (const s of ["", "Eliquis; Ozempic", "Eliquis\nOzempic"]) assert.throws(() => matcher.match(s));
});

test("reference test cases (ported from test_preoperative_medication_matcher.py)", () => {
  const ids = (s) => [...matcher.ruleIds(s)].sort();
  assert.deepEqual(ids("Synjardy XR 10/1000"), ["empagliflozin", "metformin"]);
  assert.deepEqual(ids("Humalog Mix 75/25"), ["insulin_premixed"]);
  assert.deepEqual(ids("Wegovy oral"), ["semaglutide_oral"]);
  assert.deepEqual(ids("metoprolol"), []);
  assert.deepEqual(ids("apixabanlike"), []);
  assert.deepEqual(ids("insulin lispro via pump"), ["insulin_lispro", "insulin_pump"]);
  for (const s of ["Ziac", "Soliqua", "Xultophy", "Aggrenox", "not taking Eliquis", "Voltaren gel", "semaglutide", "Lovenox", "aspirin 81 mg"]) {
    assert.equal(matcher.match(s).status, "REVIEW_REQUIRED", s);
  }
  assert.equal(matcher.match("metoprolol").status, "NO_MATCH");
});
