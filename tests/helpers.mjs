import { readFileSync } from "node:fs";
import { RegexMatcher } from "../assets/js/meds/regex-matcher.js";
import { RxNormClient } from "../assets/js/meds/rxnorm-client.js";
import { RxNormCache } from "../assets/js/meds/rxnorm-cache.js";
import { MedicationIdentifier } from "../assets/js/meds/identify.js";
import { RulesEngine } from "../assets/js/meds/rules-engine.js";

export const LIBRARY_TEXT = readFileSync(new URL("../rules/preoperative_medication_rules.json", import.meta.url), "utf8");
export const library = () => JSON.parse(LIBRARY_TEXT);
const fixture = JSON.parse(readFileSync(new URL("./fixtures/rxnav-responses.json", import.meta.url), "utf8"));

// Replays recorded RxNav responses. Unrecorded requests fail loudly.
export function fixtureFetch(log = []) {
  return async (url) => {
    const path = url.replace("https://rxnav.nlm.nih.gov/REST", "");
    log.push(url);
    const hit = fixture.responses[path];
    if (!hit) throw new Error("unrecorded RxNav request " + path);
    return new Response(JSON.stringify(hit.body), { status: hit.status });
  };
}

export function offlineFetch() {
  return async () => { throw new TypeError("network down"); };
}

export function setup({ fetch = fixtureFetch(), cache = new RxNormCache() } = {}) {
  const lib = library();
  const client = new RxNormClient({ fetch, minIntervalMs: 0, retries: 0, sleep: async () => {} });
  const matcher = new RegexMatcher(lib);
  const identifier = new MedicationIdentifier({ client, cache, matcher, rxnormVersion: fixture.rxnormVersion });
  const engine = new RulesEngine(lib);
  return { lib, client, matcher, identifier, engine, cache };
}

export const SURGERY = { date: "2027-03-04", time: "07:30", tz: "America/New_York" };
