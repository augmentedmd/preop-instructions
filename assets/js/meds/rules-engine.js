// Applies the JSON rules library to identified medications. Hold intervals,
// dose adjustments, labs, and fasting come only from the library. Conditional
// rules are resolved only from clinician-confirmed attributes, following the
// reference matcher and the library's conditional_keys.

import { computeTiming } from "./schedule.js";
import { compilePattern } from "./regex-matcher.js";
import { STATUS } from "./identify.js";

export const GROUPS = {
  hold: "Temporarily stop",
  dose_adjust: "Change the dose",
  labs_fasting: "Labs or fasting changes",
  review: "Needs individualized review",
  unidentified: "Not recognized or ambiguous",
  continue: "No change under the rules",
  no_rule: "No rule in the library"
};

const DIABETES = /^(insulin_|oral_diabetes|sglt2_inhibitor|glp1)/;

// Attribute inputs a conditional rule needs, with the library's wording.
export const CONDITIONAL_INPUTS = {
  aspirin_strength: {
    attr: "aspirinDose", label: "Actual aspirin dose",
    options: [["81", "81 mg"], ["325", "325 mg"], ["other", "Other dose"]]
  },
  enoxaparin_frequency: {
    attr: "enoxaparinRegimen", label: "Enoxaparin regimen",
    options: [["therapeutic_daily", "Therapeutic, once daily"], ["therapeutic_bid", "Therapeutic, twice daily"], ["other", "Prophylactic or other"]]
  },
  ibandronate_route: {
    attr: "ibandronateRoute", label: "Ibandronate formulation",
    options: [["oral", "Oral"], ["injection", "Injection (IV)"]]
  },
  opioid_schedule: {
    attr: "opioidSchedule", label: "How the opioid is taken",
    options: [["scheduled", "Chronic scheduled baseline dose"], ["prn", "As needed (PRN) only"], ["both", "Scheduled dose plus PRN breakthrough doses"]]
  },
  supplement_indication: {
    attr: "supplementIndication", label: "Supplement indication",
    options: [["nonessential", "Nonessential supplement"], ["necessary", "Medically necessary replacement"]]
  }
};

export class RulesEngine {
  constructor(library) {
    this.library = library;
    this.rules = new Map(library.rules.map((r) => [r.id, r]));
    this.combos = new Map(library.combination_products.map((c) => [c.id, c]));
    this.attributeRegex = Object.fromEntries(Object.entries(library.attribute_regex || {})
      .filter(([k]) => k !== "note").map(([k, v]) => [k, compilePattern(v)]));
    this.essential = library.essential_component_review_regex ? compilePattern(library.essential_component_review_regex) : null;
    this.conventions = library.timing_conventions || {};
  }

  // Text-derived candidates only. They prefill the inputs but always need confirmation.
  candidates(ident) {
    const text = ident.normalized || "";
    const test = (k) => { const re = this.attributeRegex[k]; if (!re) return false; re.lastIndex = 0; return re.test(text); };
    const out = {};
    const m = /(?<![0-9.])(81|325)\s*(?:mg|milligrams?)(?![a-z0-9])/.exec(text);
    if (m) out.aspirinDose = m[1];
    if (test("twice_daily")) out.enoxaparinFrequency = "twice_daily";
    else if (test("once_daily")) out.enoxaparinFrequency = "once_daily";
    if (test("prn")) out.prn = true;
    const route = ident.parsed && ident.parsed.route;
    const forms = ident.formulation && ident.formulation.route;
    if (route === "oral" || forms === "oral") out.ibandronateRoute = "oral";
    else if (["injection", "intravenous", "subcutaneous", "intramuscular"].includes(route) || forms === "injection") out.ibandronateRoute = "injection";
    if (out.prn) out.opioidSchedule = "prn";
    return out;
  }

  baseSpec(rule) {
    if (rule.hold_days != null) {
      return { type: "days", n: rule.hold_days, comparator: rule.hold_comparator || null, includesProcedureDay: rule.includes_procedure_day,
        unit: rule.hold_unit === "daily_doses" ? "daily_doses" : "calendar_days" };
    }
    if (rule.hold_hours != null) return { type: "hours", n: rule.hold_hours, comparator: rule.hold_comparator || null };
    if (rule.timing === "morning_of_surgery") return { type: "morning_of_surgery" };
    if (rule.timing === "while_npo") return { type: "while_npo" };
    if (rule.timing === "one_month_before_surgery") return { type: "months", n: 1 };
    return { type: "none" };
  }

  resolve(rule, viaCombination, attrs) {
    const base = { action: rule.action, requiresReview: !!rule.requires_review, resolved: false };
    if (rule.action === "hold" || rule.action === "abstain") return { ...base, spec: this.baseSpec(rule) };
    if (rule.action === "dose_adjust") return { ...base, spec: { type: "basal_insulin" }, dosePercentRange: rule.dose_percent_range || null };
    if (rule.action === "review") return { ...base, spec: { type: "none" } };
    if (rule.action !== "conditional") return { ...base, spec: { type: "none" } };

    const a = attrs || {};
    const unresolved = { ...base, action: "review", requiresReview: true, spec: { type: "none" }, needsInput: rule.conditional_key };
    switch (rule.conditional_key) {
      case "aspirin_strength":
        if (viaCombination.length) return { ...unresolved, needsInput: null, note: "Aspirin in a fixed-dose combination product: the aspirin dose-reduction rule does not apply." };
        if (a.aspirinDose === "81") return { ...base, action: "continue", requiresReview: false, resolved: true, spec: { type: "none" } };
        if (a.aspirinDose === "325") return { ...base, action: "dose_adjust", requiresReview: false, resolved: true, targetDoseMg: 81, spec: { type: "dose_change_days", n: 7 } };
        if (a.aspirinDose === "other") return { ...unresolved, needsInput: rule.conditional_key, resolved: true, note: "Aspirin dose other than 81 or 325 mg." };
        return unresolved;
      case "enoxaparin_frequency":
        if (a.enoxaparinRegimen === "therapeutic_daily") return { ...base, action: "dose_adjust", requiresReview: false, resolved: true, dosePercent: 50, spec: { type: "day_before_morning" } };
        if (a.enoxaparinRegimen === "therapeutic_bid") return { ...base, action: "hold", requiresReview: false, resolved: true, spec: { type: "day_before_evening" } };
        if (a.enoxaparinRegimen === "other") return { ...unresolved, resolved: true, note: "Prophylactic or other enoxaparin regimens are outside this protocol." };
        return unresolved;
      case "ibandronate_route":
        if (a.ibandronateRoute === "oral") return { ...base, action: "hold", requiresReview: false, resolved: true, spec: { type: "morning_of_surgery" } };
        if (a.ibandronateRoute === "injection") return { ...base, action: "continue", requiresReview: false, resolved: true, spec: { type: "none" } };
        return unresolved;
      case "opioid_schedule":
        if (a.opioidSchedule === "scheduled") return { ...base, action: "continue", requiresReview: false, resolved: true, spec: { type: "none" } };
        if (a.opioidSchedule === "prn") return { ...base, action: "hold", requiresReview: false, resolved: true, spec: { type: "day_of_surgery" }, scope: "prn" };
        if (a.opioidSchedule === "both") return { ...base, action: "hold", requiresReview: false, resolved: true, spec: { type: "day_of_surgery" }, scope: "prn_only" };
        return unresolved;
      case "supplement_indication":
        if (a.supplementIndication === "nonessential" && rule.conditional_hold_days != null) {
          return { ...base, action: "hold", requiresReview: false, resolved: true, spec: { type: "days", n: rule.conditional_hold_days, comparator: null, includesProcedureDay: undefined, unit: "calendar_days" } };
        }
        if (a.supplementIndication === "necessary") return { ...unresolved, resolved: true, note: "Medically necessary replacement: individualized instructions." };
        return unresolved;
      default:
        return unresolved;
    }
  }

  // ident: result of MedicationIdentifier.identify. attrs: confirmed conditional inputs.
  // ctx: { surgery: {date, time, tz}, scope: {renalImpairment, outOfScope} }
  evaluate(ident, attrs = {}, ctx = {}) {
    const surgery = ctx.surgery || {};
    const scope = ctx.scope || {};
    const combos = (ident.combinations || []).map((c) => this.combos.get(c.id) || c);
    const reasons = (ident.reviewReasons || []).slice();
    const notes = [];

    const components = (ident.ruleIds || []).filter((id) => this.rules.has(id)).map((id) => {
      const rule = this.rules.get(id);
      const via = combos.filter((c) => (c.component_rule_ids || []).includes(id)).map((c) => c.id);
      const resolution = this.resolve(rule, via, attrs);
      const timing = computeTiming(resolution.spec, surgery, this.conventions);
      return { ruleId: id, rule, viaCombination: via, resolution, timing, draft: rule.source === "proposed_supplemental" };
    });

    const result = {
      key: ident.key, ident, components, combinations: combos, notes, reviewReasons: reasons,
      governing: null, group: null, labs: [], fasting: null, needsInput: [], draft: components.some((c) => c.draft),
      library: { version: this.library.library_version, schema: this.library.schema_version }
    };

    for (const c of components) {
      if (c.resolution.needsInput && CONDITIONAL_INPUTS[c.resolution.needsInput]) {
        result.needsInput.push({ ruleId: c.ruleId, key: c.resolution.needsInput, ...CONDITIONAL_INPUTS[c.resolution.needsInput] });
      }
      if (c.rule.required_tests) for (const t of c.rule.required_tests) result.labs.push({ ...t, ruleId: c.ruleId });
      if (c.rule.fasting) result.fasting = { ...c.rule.fasting, ruleId: c.ruleId, routineAfterDays: c.rule.routine_fasting_after_cessation_days, routineComparator: c.rule.routine_fasting_comparator };
      if (c.resolution.note) notes.push(c.resolution.note);
      if (c.rule.route_review) reasons.push(c.rule.generic_name + ": confirm route and formulation; do not apply a systemic hold to a topical or ophthalmic product.");
      if (c.resolution.requiresReview) {
        reasons.push(c.rule.generic_name + ": " + (c.resolution.needsInput ? "confirm the details below to apply the rule." : "individualized review required by the rule."));
      }
      if (c.rule.action === "review" && c.rule.conditional_hold_days != null) {
        notes.push(c.rule.generic_name + ": the library suggests a " + c.rule.conditional_hold_days + "-day hold if interruption is indicated, after individualized review.");
      }
    }

    if (ident.regex && ident.regex.warnings) {
      for (const w of ident.regex.warnings) if (!/confirm route\/formulation/.test(w)) reasons.push(w);
    }
    if (this.essential && components.length) {
      const names = [ident.normalized].concat(ident.genericNames || [], ident.brandNames || []).join(" | ").toLowerCase();
      this.essential.lastIndex = 0;
      const m = this.essential.exec(names);
      if (m && !reasons.some((r) => /essential/.test(r))) reasons.push("Contains " + m[0] + ", an essential medication that should not be interrupted without a plan.");
    }
    for (const c of combos) {
      if (c.requires_review) reasons.push("Combination product " + (c.brand_names && c.brand_names[0] || c.id) + ": " + (c.instructions || "individualized plan required."));
    }

    if (ident.status === STATUS.UNRECOGNIZED || ident.status === STATUS.AMBIGUOUS) {
      result.group = "unidentified";
      return result;
    }
    if (!components.length) {
      result.group = combos.some((c) => c.requires_review) ? "review" : "no_rule";
      if (result.group === "no_rule") notes.push("No rule in the library for this medication. This is not confirmation that it is safe to continue; reconcile with the prescriber.");
      return result;
    }

    if (scope.renalImpairment) reasons.push("Known renal impairment: outside the protocol's normal-renal-function default. Individualized plan required.");
    if (scope.outOfScope) reasons.push("Complex cardiovascular or thrombotic condition: outside the protocol scope. Individualized plan required.");

    const actions = components.map((c) => c.resolution.action);
    if (components.length > 1) {
      const holds = components.filter((c) => ["hold", "abstain"].includes(c.resolution.action));
      const others = components.filter((c) => !["hold", "abstain"].includes(c.resolution.action));
      if (holds.length && others.length) {
        reasons.push("Ingredients have different instructions (" + components.map((c) => c.rule.generic_name + ": " + c.resolution.action.replace("_", " ")).join("; ") +
          "). The most restrictive hold is not applied automatically.");
      } else if (holds.length === components.length) {
        const gov = holds.slice().sort((x, y) => y.timing.sortDays - x.timing.sortDays)[0];
        result.governing = gov.ruleId;
        notes.push("Combination: the most restrictive ingredient rule (" + gov.rule.generic_name + ") applies to the whole product.");
      }
    } else {
      result.governing = components[0].ruleId;
    }

    if (ident.multipleIngredient || (ident.ingredients && ident.ingredients.length > 1)) {
      const ruled = new Set(components.map((c) => c.rule.generic_name.toLowerCase()));
      const unruled = (ident.genericNames || []).filter((g) => !Array.from(ruled).some((r) => r.includes(g.toLowerCase()) || g.toLowerCase().includes(r)));
      if (unruled.length && components.some((c) => c.resolution.action !== "continue")) {
        notes.push("Also contains " + unruled.join(", ") + " (no rule in the library). Any hold applies to the whole product.");
      }
    }

    if (reasons.length || actions.includes("review") || components.some((c) => c.resolution.requiresReview)) {
      result.group = "review";
    } else {
      const gov = components.find((c) => c.ruleId === result.governing) || components[0];
      const act = gov.resolution.action;
      result.group = act === "hold" || act === "abstain" ? "hold" : act === "dose_adjust" ? "dose_adjust" : act === "continue" ? "continue" : "review";
    }
    if (components.some((c) => DIABETES.test(c.rule.category))) result.diabetes = true;
    return result;
  }
}
