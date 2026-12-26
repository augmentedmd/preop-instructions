// Validates the rules library: structure, references, duplicates, and
// contradictions. Used by the app at load time (errors block the medication
// module) and by `node tools/validate-rules.mjs`.

import { compilePattern } from "./regex-matcher.js";
import { normalizeText } from "./normalize.js";

const ACTIONS = ["hold", "dose_adjust", "conditional", "review", "abstain"];
const TIMINGS = ["morning_of_surgery", "while_npo", "one_month_before_surgery"];
const COMPARATORS = [">", ">="];
const HOLD_UNITS = ["daily_doses"];

const TOP_LEVEL = {
  schema_version: "string",
  title: "string",
  status: "string",
  scope: "string",
  source_definitions: "object",
  matching_contract: "object",
  general_rules: "array",
  conditional_keys: "object",
  essential_component_review_regex: "string",
  precedence: "object",
  rules: "array",
  combination_products: "array"
};

const RULE_FIELDS = {
  id: "string", category: "string", generic_name: "string", brand_names: "array", other_aliases: "array",
  regex: "string", action: "string", source: "string", requires_review: "boolean"
};

const OPTIONAL_RULE_FIELDS = {
  instructions: "string", source_pages: "array", timing: "string", hold_days: "number", hold_hours: "number",
  conditional_key: "string", hold_comparator: "string", route_review: "boolean", includes_procedure_day: "boolean",
  fasting: "object", routine_fasting_after_cessation_days: "number|null", conditional_hold_days: "number",
  routine_fasting_comparator: "string", fallback_only: "boolean", dose_percent_range: "array", hold_unit: "string",
  required_tests: "array", local_modification: "string"
};

function typeOf(v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}

function checkType(value, expected) {
  return expected.split("|").includes(typeOf(value));
}

export function validateLibrary(lib) {
  const errors = [];
  const warnings = [];
  const err = (where, msg) => errors.push(where + ": " + msg);
  const warn = (where, msg) => warnings.push(where + ": " + msg);

  if (typeOf(lib) !== "object") return { errors: ["library: not a JSON object"], warnings };
  for (const [k, t] of Object.entries(TOP_LEVEL)) {
    if (!(k in lib)) err("library", "missing " + k);
    else if (!checkType(lib[k], t)) err("library", k + " should be " + t);
  }
  if (errors.length) return { errors, warnings };
  if (lib.timing_conventions != null) {
    const v = lib.timing_conventions.hold_days_includes_procedure_day;
    if (!(v === null || v === true || v === false || v === undefined)) err("timing_conventions", "hold_days_includes_procedure_day must be true, false, or null");
  }
  if (lib.change_log != null) {
    if (!Array.isArray(lib.change_log) || !lib.change_log.every((e) => e && typeof e.version === "string" && Array.isArray(e.changes))) {
      err("change_log", "each entry needs a version and a list of changes");
    } else if (lib.library_version && lib.change_log.length && lib.change_log[0].version !== lib.library_version) {
      err("change_log", "newest entry is " + lib.change_log[0].version + " but library_version is " + lib.library_version);
    }
  }

  const tryCompile = (where, source) => {
    try { compilePattern(source); return true; } catch (e) { err(where, "regex does not compile: " + e.message); return false; }
  };
  tryCompile("essential_component_review_regex", lib.essential_component_review_regex);

  const ids = new Map();
  const aliasOwner = new Map();
  const addAlias = (alias, owner) => {
    const key = normalizeText(alias);
    if (!key) return;
    if (!aliasOwner.has(key)) aliasOwner.set(key, new Set());
    aliasOwner.get(key).add(owner);
  };

  lib.rules.forEach((r, i) => {
    const where = "rules[" + i + "]" + (r && r.id ? " (" + r.id + ")" : "");
    if (typeOf(r) !== "object") { err(where, "not an object"); return; }
    for (const [k, t] of Object.entries(RULE_FIELDS)) {
      if (!(k in r)) err(where, "missing " + k);
      else if (!checkType(r[k], t)) err(where, k + " should be " + t);
    }
    for (const [k, t] of Object.entries(OPTIONAL_RULE_FIELDS)) {
      if (k in r && !checkType(r[k], t)) err(where, k + " should be " + t);
    }
    for (const k of Object.keys(r)) {
      if (!(k in RULE_FIELDS) && !(k in OPTIONAL_RULE_FIELDS) && k !== "rxnorm") warn(where, "unknown field " + k);
    }
    if (typeof r.id !== "string") return;
    if (!/^[a-z0-9_]+$/.test(r.id)) err(where, "id must be lowercase letters, digits, and underscores");
    if (ids.has(r.id)) err(where, "duplicate id (also " + ids.get(r.id) + ")");
    ids.set(r.id, where);
    if (!ACTIONS.includes(r.action)) err(where, "unknown action " + r.action);
    if (!(r.source in lib.source_definitions)) err(where, "source " + r.source + " is not in source_definitions");
    if (r.timing && !TIMINGS.includes(r.timing)) err(where, "unknown timing " + r.timing);
    if (r.hold_comparator && !COMPARATORS.includes(r.hold_comparator)) err(where, "unknown hold_comparator " + r.hold_comparator);
    if (r.hold_unit && !HOLD_UNITS.includes(r.hold_unit)) err(where, "unknown hold_unit " + r.hold_unit);

    // Contradictions and missing timing.
    const timingFields = ["hold_days", "hold_hours", "timing"].filter((k) => r[k] != null);
    if ((r.action === "hold" || r.action === "abstain") && !timingFields.length) err(where, r.action + " rule has no hold_days, hold_hours, or timing");
    if (timingFields.length > 1) err(where, "more than one timing field: " + timingFields.join(", "));
    if (r.hold_comparator && r.hold_days == null) err(where, "hold_comparator without hold_days");
    if (r.includes_procedure_day != null && r.hold_days == null) err(where, "includes_procedure_day without hold_days");
    if (r.hold_unit && r.hold_days == null) err(where, "hold_unit without hold_days");
    if (r.action === "conditional" && !r.conditional_key) err(where, "conditional rule without conditional_key");
    if (r.conditional_key && !(r.conditional_key in lib.conditional_keys)) err(where, "conditional_key " + r.conditional_key + " is not in conditional_keys");
    if (r.action === "dose_adjust" && !r.dose_percent_range && !r.instructions) err(where, "dose_adjust rule without dose_percent_range or instructions");
    if (r.dose_percent_range) {
      const [a, b] = r.dose_percent_range;
      if (!(a > 0 && b <= 100 && a <= b)) err(where, "dose_percent_range must be [low, high] within 1-100");
    }
    if (r.hold_days != null && !(r.hold_days > 0)) err(where, "hold_days must be positive");
    if (r.hold_hours != null && !(r.hold_hours > 0)) err(where, "hold_hours must be positive");
    if (r.fasting) {
      for (const k of ["clear_liquids_only_hours", "strict_npo_hours"]) {
        if (r.fasting[k] != null && !(r.fasting[k] > 0)) err(where, "fasting." + k + " must be positive");
      }
      if (r.fasting.clear_liquids_only_hours != null && r.fasting.strict_npo_hours != null &&
        r.fasting.clear_liquids_only_hours < r.fasting.strict_npo_hours) err(where, "clear-liquids window is shorter than strict NPO window");
    }
    (r.required_tests || []).forEach((t, j) => {
      if (!t.test || typeof t.within_hours_before_surgery !== "number") err(where, "required_tests[" + j + "] needs test and within_hours_before_surgery");
    });
    if (r.fallback_only && r.action === "hold") warn(where, "fallback_only rule is a hold; class-level mentions usually need review");
    if (r.source === "mshs_123" && !(r.source_pages || []).length) warn(where, "mshs_123 rule without source_pages");

    if (typeof r.regex === "string" && tryCompile(where, r.regex)) {
      const re = compilePattern(r.regex);
      for (const alias of [r.generic_name].concat(r.brand_names || [], r.other_aliases || [])) {
        re.lastIndex = 0;
        if (!re.test(normalizeText(alias))) err(where, "regex does not match its own alias \"" + alias + "\"");
        addAlias(alias, "rule:" + r.id);
      }
    }
  });

  const comboIds = new Set();
  lib.combination_products.forEach((c, i) => {
    const where = "combination_products[" + i + "]" + (c && c.id ? " (" + c.id + ")" : "");
    if (typeof c.id !== "string") { err(where, "missing id"); return; }
    if (ids.has(c.id) || comboIds.has(c.id)) err(where, "duplicate id " + c.id);
    comboIds.add(c.id);
    if (!Array.isArray(c.component_rule_ids)) err(where, "component_rule_ids should be an array");
    else c.component_rule_ids.forEach((rid) => { if (!ids.has(rid)) err(where, "unknown component rule " + rid); });
    if (typeof c.requires_review !== "boolean") err(where, "requires_review should be boolean");
    if (typeof c.regex === "string" && tryCompile(where, c.regex)) {
      const re = compilePattern(c.regex);
      for (const alias of (c.brand_names || []).concat(c.other_aliases || [])) {
        re.lastIndex = 0;
        if (!re.test(normalizeText(alias))) err(where, "regex does not match its own alias \"" + alias + "\"");
        addAlias(alias, "combination:" + c.id);
      }
    }
  });

  for (const [rid, suppressed] of Object.entries(lib.precedence)) {
    if (!ids.has(rid)) err("precedence", "unknown rule " + rid);
    for (const s of suppressed) {
      if (!ids.has(s)) err("precedence." + rid, "unknown rule " + s);
      if (s === rid) err("precedence." + rid, "rule suppresses itself");
      if ((lib.precedence[s] || []).includes(rid)) err("precedence." + rid, "circular precedence with " + s);
    }
  }

  for (const [alias, owners] of aliasOwner) {
    if (owners.size > 1) warn("aliases", "\"" + alias + "\" is listed by " + Array.from(owners).sort().join(" and "));
  }
  return { errors, warnings };
}
