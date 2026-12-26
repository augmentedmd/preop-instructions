import { test } from "node:test";
import assert from "node:assert/strict";
import { setup, fixtureFetch, offlineFetch } from "./helpers.mjs";
import { STATUS, MedicationIdentifier } from "../assets/js/meds/identify.js";
import { RegexMatcher } from "../assets/js/meds/regex-matcher.js";
import { RxNormCache } from "../assets/js/meds/rxnorm-cache.js";

const sorted = (a) => [...a].sort();

test("brand names resolve through RxNorm to their ingredients", async () => {
  const { identifier } = setup();
  const cases = {
    "Eliquis 5 mg tablet BID": [["apixaban"], ["apixaban"]],
    "Hyzaar 50-12.5 mg daily": [["hydrochlorothiazide", "losartan"], ["hydrochlorothiazide", "losartan"]],
    "Synjardy XR 25/1000 mg": [["empagliflozin", "metformin"], ["empagliflozin", "metformin"]],
    "Soliqua 100/33 pen": [["insulin_glargine", "lixisenatide"], ["insulin glargine", "lixisenatide"]],
    "Steglujan 5/100": [["ertugliflozin", "sitagliptin"], ["ertugliflozin", "sitagliptin"]],
    "Plavix 75 mg": [["clopidogrel"], ["clopidogrel"]],
    "Mounjaro 5 mg": [["tirzepatide"], ["tirzepatide"]]
  };
  for (const [text, [rules, generics]] of Object.entries(cases)) {
    const r = await identifier.identify({ text });
    assert.equal(r.status, STATUS.IDENTIFIED, text);
    assert.match(r.method, /^rxnorm/, text);
    assert.deepEqual(sorted(r.ruleIds), rules, text);
    assert.deepEqual(sorted(r.genericNames), generics, text);
  }
});

test("Hyzaar keeps the product-level RxCUI for the entered strength", async () => {
  const r = await setup().identifier.identify({ text: "Hyzaar 50-12.5 mg daily" });
  assert.equal(r.productTty, "SBD");
  assert.match(r.productName, /losartan potassium 50 MG.*hydrochlorothiazide 12.5 MG|hydrochlorothiazide 12.5 MG.*losartan potassium 50 MG/);
  assert.equal(r.ownBrand, "Hyzaar");
});

test("premixed insulin stays distinct from its rapid-acting component", async () => {
  const { identifier } = setup();
  assert.deepEqual((await identifier.identify({ text: "Humalog Mix 75/25 KwikPen" })).ruleIds, ["insulin_premixed"]);
  assert.deepEqual((await identifier.identify({ text: "Humalog 100 units/mL" })).ruleIds, ["insulin_lispro"]);
});

test("oral and injectable semaglutide are distinct; Ozempic follows the library's brand mapping", async () => {
  const { identifier } = setup();
  assert.deepEqual((await identifier.identify({ text: "Rybelsus 7 mg tablet daily" })).ruleIds, ["semaglutide_oral"]);
  assert.deepEqual((await identifier.identify({ text: "Ozempic 1 mg subcutaneous pen" })).ruleIds, ["semaglutide_weekly"]);
  // RxNorm lists an oral tablet under the Ozempic brand; the library maps the brand to the weekly injection.
  const oz = await identifier.identify({ text: "Ozempic 1 mg weekly" });
  assert.equal(oz.status, STATUS.IDENTIFIED);
  assert.deepEqual(oz.ruleIds, ["semaglutide_weekly"]);
  assert.match(oz.notes.join(" "), /more than one formulation .*Oral Tablet.*maps the entered name to semaglutide injection/);
});

test("formulations with different rules are flagged when the entered name does not pick one", async () => {
  const stub = {
    rxcuisByName: async () => ["1991302"],
    rxcuisByNdc: async () => [],
    approximateTerm: async () => [],
    properties: async () => ({ rxcui: "1991302", name: "semaglutide", tty: "IN" }),
    allRelated: async () => ({
      IN: [{ rxcui: "1991302", name: "semaglutide", tty: "IN" }],
      SCDF: [{ rxcui: "1", name: "semaglutide Oral Tablet", tty: "SCDF" }, { rxcui: "2", name: "semaglutide Pen Injector", tty: "SCDF" }],
      DF: [{ rxcui: "3", name: "Oral Tablet", tty: "DF" }, { rxcui: "4", name: "Pen Injector", tty: "DF" }]
    })
  };
  const id = new MedicationIdentifier({ client: stub, cache: new RxNormCache(), matcher: new RegexMatcher(setup().lib) });
  const amb = await id.identify({ text: "semaglutide" });
  assert.equal(amb.status, STATUS.AMBIGUOUS);
  assert.deepEqual(sorted(amb.ruleIds), ["semaglutide_oral", "semaglutide_weekly"]);
  assert.match(amb.reviewReasons.join(" "), /more than one formulation/);
});

test("immediate- and extended-release exenatide are distinct", async () => {
  const { identifier } = setup();
  assert.deepEqual((await identifier.identify({ text: "Byetta 10 mcg BID" })).ruleIds, ["exenatide_ir"]);
  assert.deepEqual((await identifier.identify({ text: "Bydureon BCise 2 mg weekly" })).ruleIds, ["exenatide_er"]);
});

test("RxCUI and NDC are used before any text matching; an invalid RxCUI is not trusted", async () => {
  const { identifier } = setup();
  const byRxcui = await identifier.identify({ text: "RXCUI:1364447" });
  assert.equal(byRxcui.method, "rxcui");
  assert.deepEqual(byRxcui.ruleIds, ["apixaban"]);
  const byNdc = await identifier.identify({ text: "NDC:00003-0894-21" });
  assert.equal(byNdc.method, "ndc");
  assert.deepEqual(byNdc.ruleIds, ["apixaban"]);
  const bad = await identifier.identify({ text: "RXCUI:99999999" });
  assert.equal(bad.status, STATUS.UNRECOGNIZED);
  assert.match(bad.notes.join(" "), /not a valid RxNorm concept/);
});

test("identified-without-a-rule is distinct from unrecognized", async () => {
  const { identifier } = setup();
  const lt4 = await identifier.identify({ text: "levothyroxine 50 mcg" });
  assert.equal(lt4.status, STATUS.IDENTIFIED_NO_RULE);
  assert.deepEqual(lt4.genericNames, ["levothyroxine"]);
  const unknown = await identifier.identify({ text: "Zzqvort 10 mg" });
  assert.equal(unknown.status, STATUS.UNRECOGNIZED);
});

test("misspellings resolve only when RxNorm finds a consistent match", async () => {
  const r = await setup().identifier.identify({ text: "lisinoprill 10 mg" });
  assert.equal(r.status, STATUS.IDENTIFIED);
  assert.deepEqual(r.ruleIds, ["lisinopril"]);
});

test("offline: falls back to the regex library and says so", async () => {
  const { identifier } = setup({ fetch: offlineFetch() });
  const r = await identifier.identify({ text: "Eliquis 5 mg" });
  assert.equal(r.status, STATUS.REGEX_ONLY);
  assert.equal(r.rxnormStatus, "unavailable");
  assert.deepEqual(r.ruleIds, ["apixaban"]);
  const u = await identifier.identify({ text: "Zzqvort 10 mg" });
  assert.equal(u.status, STATUS.UNRECOGNIZED);
  assert.match(u.reviewReasons.join(" "), /could not be reached/);
});

test("results are cached, including the fields the spec lists", async () => {
  const cache = new RxNormCache();
  const { identifier, client } = setup({ cache });
  await identifier.identify({ text: "Plavix 75 mg" });
  const count = client.requestCount;
  const again = await identifier.identify({ text: "Plavix 75 mg" });
  assert.equal(client.requestCount, count);
  assert.match(again.notes.join(" "), /local cache/);
  const rec = (await cache.getIdentification("name:plavix 75 mg")).record;
  for (const k of ["original", "normalized", "productRxcui", "ingredientRxcuis", "genericNames", "brandNames", "doseForms", "routes", "method", "confidence", "retrievedAt", "rxnormVersion"]) {
    assert.ok(k in rec, "cache record missing " + k);
  }
});

test("a cached result is used when RxNorm later goes offline", async () => {
  const cache = new RxNormCache();
  await setup({ cache }).identifier.identify({ text: "Plavix 75 mg" });
  const r = await setup({ cache, fetch: offlineFetch() }).identifier.identify({ text: "Plavix 75 mg" });
  assert.equal(r.status, STATUS.IDENTIFIED);
  assert.match(r.method, /^rxnorm/);
});

test("clinician corrections override automatic identification", async () => {
  const cache = new RxNormCache();
  const { identifier } = setup({ cache, fetch: offlineFetch() });
  await cache.putCorrection({ key: "zzqvort 10 mg", kind: "rule_ids", ruleIds: ["clopidogrel"], reason: "test" });
  const r = await identifier.identify({ text: "Zzqvort 10 mg" });
  assert.equal(r.method, "manual");
  assert.deepEqual(r.ruleIds, ["clopidogrel"]);
  await cache.putCorrection({ key: "zzqvort 10 mg", kind: "no_rule", genericName: "zzqvortide", reason: "test" });
  assert.equal((await identifier.identify({ text: "Zzqvort 10 mg" })).status, STATUS.IDENTIFIED_NO_RULE);
});

test("RxNorm and regex disagreeing is flagged for manual review", async () => {
  // Stub RxNorm that says every name is apixaban.
  const stub = {
    rxcuisByName: async () => ["1364430"],
    rxcuisByNdc: async () => [],
    approximateTerm: async () => [],
    properties: async () => ({ rxcui: "1364430", name: "apixaban", tty: "IN" }),
    allRelated: async () => ({ IN: [{ rxcui: "1364430", name: "apixaban", tty: "IN" }], SCDF: [{ rxcui: "1", name: "apixaban Oral Tablet", tty: "SCDF" }], DF: [{ rxcui: "2", name: "Oral Tablet", tty: "DF" }] })
  };
  const lib = setup().lib;
  const id = new MedicationIdentifier({ client: stub, cache: new RxNormCache(), matcher: new RegexMatcher(lib) });
  const r = await id.identify({ text: "warfarin 5 mg" });
  assert.equal(r.status, STATUS.AMBIGUOUS);
  assert.deepEqual(r.conflict, { rxnorm: ["apixaban"], regex: ["warfarin"] });
});

test("only medication text reaches RxNav", async () => {
  const log = [];
  const { identifier } = setup({ fetch: fixtureFetch(log) });
  await identifier.identify({ text: "Synjardy XR 25/1000 mg" });
  for (const url of log) assert.match(url, /^https:\/\/rxnav\.nlm\.nih\.gov\/REST\/(rxcui|approximateTerm|version)/);
});
