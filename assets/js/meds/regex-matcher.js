// Regex fallback matcher: a JavaScript port of MedicationMatcher.match() in
// rules/preoperative_medication_matcher.py. tests/regex-parity.test.mjs checks
// it against the Python reference on every alias and the reference test cases.
//
// It only recognizes rules. It does not resolve conditional rules or decide
// what the patient should do; rules-engine.js does that.

import { normalizeText } from "./normalize.js";

// The JSON uses Python `re` syntax. JavaScript (without the u flag) accepts
// it as-is, except that Python allows escaping "#".
export function compilePattern(source) {
  return new RegExp(String(source).replace(/\\#/g, "#"), "g");
}

const NEGATION = /\b(?:not taking|no longer|discontinued|stopped|allergic to|allergy to|denies|previously|history of)\b/;
const U500 = /(?<![a-z0-9])u[ -]?500(?![a-z0-9])/;
const PUMP = /\bpump\b/;

export class RegexMatcher {
  constructor(library) {
    this.library = library;
    this.rules = new Map(library.rules.map((r) => [r.id, r]));
    this.compiled = library.rules.map((r) => [r, compilePattern(r.regex)]);
    this.combos = library.combination_products.map((c) => [c, compilePattern(c.regex)]);
    this.essential = compilePattern(library.essential_component_review_regex);
  }

  static hits(compiled, text) {
    const out = [];
    for (const [rule, re] of compiled) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(text)) !== null) {
        out.push([rule, m.index, m.index + m[0].length, m[0]]);
        if (m[0].length === 0) re.lastIndex++;
      }
    }
    return out;
  }

  static contained(hit, others) {
    const [r, a, b] = hit;
    return others.some(([x, c, d]) => x.id !== r.id && c <= a && b <= d && (c < a || b < d));
  }

  match(medication) {
    if (typeof medication !== "string" || !medication.trim()) throw new Error("Provide one nonempty medication product string.");
    if (medication.length > 1000 || medication.includes("\n") || medication.includes(";")) {
      throw new Error("Provide one product per record, not a medication list or narrative.");
    }
    const text = normalizeText(medication);
    let comboHits = RegexMatcher.hits(this.combos, text);
    comboHits = comboHits.filter((h) => !RegexMatcher.contained(h, comboHits));
    let hits = RegexMatcher.hits(this.compiled, text);
    hits = hits.filter((h) => !RegexMatcher.contained(h, hits));
    comboHits = comboHits.filter((h) => !(h[0].component_rule_ids.length === 0 &&
      hits.some(([, a, b]) => a <= h[1] && h[2] <= b && (a < h[1] || h[2] < b))));

    const matches = new Map();
    for (const [r, , , m] of hits) matches.set(r.id, { rule_id: r.id, matched_text: [m], via_combination: [] });
    const combinations = new Map();
    for (const [c, , , m] of comboHits) {
      combinations.set(c.id, { ...c, matched_text: m });
      for (const rid of c.component_rule_ids) {
        if (!matches.has(rid)) matches.set(rid, { rule_id: rid, matched_text: [], via_combination: [] });
        const entry = matches.get(rid);
        if (!entry.via_combination.includes(c.id)) entry.via_combination.push(c.id);
      }
    }
    if (matches.has("insulin_regular") && U500.test(text)) {
      matches.set("insulin_u500", { rule_id: "insulin_u500", matched_text: ["u-500"], via_combination: [] });
    }
    for (const [rid, suppressed] of Object.entries(this.library.precedence)) {
      if (matches.has(rid)) for (const other of suppressed) matches.delete(other);
    }
    for (const rid of Array.from(matches.keys())) {
      const r = this.rules.get(rid);
      if (r.fallback_only) {
        const cat = r.category;
        const covered = Array.from(matches.keys()).some((x) => {
          if (x === rid) return false;
          const o = this.rules.get(x);
          return !o.fallback_only && (o.category === cat || (rid === "unknown_insulin" && o.category.startsWith("insulin")));
        });
        if (covered) matches.delete(rid);
      }
    }
    if (Array.from(matches.keys()).some((x) => this.rules.get(x).category.startsWith("insulin")) && PUMP.test(text)) {
      if (!matches.has("insulin_pump")) matches.set("insulin_pump", { rule_id: "insulin_pump", matched_text: ["pump"], via_combination: [] });
    }

    const warnings = [];
    if (NEGATION.test(text)) warnings.push("Possible inactive/negated medication mention; reconcile active status.");
    this.essential.lastIndex = 0;
    if (matches.size && this.essential.test(text)) {
      warnings.push("Possible essential continuation medication in same record; reconcile combination or separate products before holding.");
    }
    if (combinations.size > 1) warnings.push("Multiple combination products detected; confirm this is a single product record.");

    const results = [];
    for (const [rid, m] of matches) {
      const r = this.rules.get(rid);
      if (r.route_review) warnings.push(rid + ": confirm route/formulation; do not apply systemic hold to topical or ophthalmic product automatically.");
      results.push({ ...m, rule: r });
    }
    const review = warnings.length > 0 ||
      Array.from(combinations.values()).some((c) => c.requires_review) ||
      results.some((r) => r.rule.requires_review);
    let status;
    if (!results.length && !combinations.size) status = "NO_MATCH";
    else if (review) status = "REVIEW_REQUIRED";
    else if (results.some((r) => r.rule.source === "proposed_supplemental")) status = "MATCHED_DRAFT_RULE";
    else status = "MATCHED_RULE";
    return {
      input: medication,
      normalized_input: text,
      status,
      warnings: Array.from(new Set(warnings)),
      matches: results,
      combination_products: Array.from(combinations.values()).map(({ regex, ...c }) => c)
    };
  }

  ruleIds(medication) {
    return new Set(this.match(medication).matches.map((m) => m.rule_id));
  }
}
