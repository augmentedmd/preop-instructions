// Records live RxNav responses for the identification tests, so the tests run
// offline and deterministically. Only medication names and identifiers are sent.
//   node tools/record-rxnav-fixtures.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { RxNormClient } from "../assets/js/meds/rxnorm-client.js";
import { RegexMatcher } from "../assets/js/meds/regex-matcher.js";
import { MedicationIdentifier } from "../assets/js/meds/identify.js";
import { RxNormCache } from "../assets/js/meds/rxnorm-cache.js";

export const FIXTURE_MEDS = [
  "Eliquis 5 mg tablet BID", "Hyzaar 50-12.5 mg daily", "Synjardy XR 25/1000 mg", "Soliqua 100/33 pen",
  "Humalog Mix 75/25 KwikPen", "Humalog 100 units/mL", "Rybelsus 7 mg tablet daily", "Ozempic 1 mg weekly",
  "Ozempic 1 mg subcutaneous pen", "Byetta 10 mcg BID", "Bydureon BCise 2 mg weekly", "Plavix 75 mg",
  "warfarin 5 mg", "aspirin 81 mg", "Lantus SoloStar 20 units at bedtime", "metformin ER 500 mg",
  "Steglatro 5 mg", "Segluromet 2.5/500", "Steglujan 5/100", "fish oil 1000 mg", "levothyroxine 50 mcg",
  "lisinoprill 10 mg", "Zzqvort 10 mg", "RXCUI:1364447", "NDC:00003-0894-21", "RXCUI:99999999",
  "Lovenox 80 mg BID", "Mounjaro 5 mg", "Jardiance 10 mg", "Vitamin D3 2000 IU", "aspirin 325 mg daily", "metformin 1000 mg BID", "Humalog sliding scale"
];

const lib = JSON.parse(readFileSync(new URL("../rules/preoperative_medication_rules.json", import.meta.url)));
const responses = {};
const recordingFetch = async (url, init) => {
  const res = await fetch(url, init);
  const body = await res.text();
  responses[url.replace("https://rxnav.nlm.nih.gov/REST", "")] = { status: res.status, body: body ? JSON.parse(body) : {} };
  return new Response(body, { status: res.status });
};

const client = new RxNormClient({ fetch: recordingFetch });
const version = await client.version();
const id = new MedicationIdentifier({ client, cache: new RxNormCache(), matcher: new RegexMatcher(lib), rxnormVersion: version });
for (const text of FIXTURE_MEDS) {
  const r = await id.identify({ text });
  console.log(text.padEnd(36), r.status.padEnd(20), (r.method || "").padEnd(18), (r.ruleIds || []).join(","), "|", (r.genericNames || []).join(" / "), "|", r.reviewReasons.join(" // "));
}
writeFileSync(new URL("../tests/fixtures/rxnav-responses.json", import.meta.url), JSON.stringify({ recorded: new Date().toISOString(), rxnormVersion: version, responses }, null, 1) + "\n");
console.log("requests:", Object.keys(responses).length);
