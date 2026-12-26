// Staff medication review: identification, grouped recommendations,
// clinician corrections and overrides, and finalization. Publishes its state
// to the packet renderer (app.js) through window.PreopMeds and the
// "preop-meds-change" event. Nothing patient-level is stored.

import { normalizeText } from "./normalize.js";
import { RegexMatcher } from "./regex-matcher.js";
import { validateLibrary } from "./rules-validate.js";
import { RxNormClient } from "./rxnorm-client.js";
import { RxNormCache, createStore } from "./rxnorm-cache.js";
import { MedicationIdentifier, STATUS } from "./identify.js";
import { RulesEngine, GROUPS } from "./rules-engine.js";
import { buildPatientInstructions, displayName } from "./instructions.js";
import { identifierRisk } from "./privacy.js";
import { formatDate } from "./schedule.js";

const RULES_URL = "rules/preoperative_medication_rules.json";
const MAX_MEDS = 60;
const $ = (id) => document.getElementById(id);

const SOURCE_LABEL = {
  mshs_123: "Mount Sinai Policy 123",
  practice_selected: "Practice-specific modification",
  proposed_supplemental: "Supplemental rule (needs clinical validation)"
};
const ACTION_LABEL = { hold: "Hold", abstain: "Abstain", dose_adjust: "Adjust dose", continue: "Continue", review: "Review", conditional: "Needs details" };
const CLASS_WORDS = { glp1: "GLP-1", sglt2: "SGLT2", nsaid: "NSAID", ace: "ACE", arb: "ARB", arni: "ARNI", adhd: "ADHD", pde5: "PDE5", jak: "JAK", gi: "GI", prn: "PRN" };

const state = {
  loaded: false, error: null, library: null, sha256: null, validation: null,
  rxnormVersion: null, rxnormOnline: null,
  entries: new Map(), order: [], checking: false, checkedText: null,
  finalized: null, evaluations: [], instructions: null
};
let matcher, engine, identifier, cache, client;

function h(tag, attrs, children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "text") node.textContent = v;
    else if (k === "className") node.className = v;
    else if (k === "hidden") node.hidden = true;
    else node.setAttribute(k, v === true ? "" : v);
  }
  for (const c of [].concat(children || [])) {
    if (c == null || c === false) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

function humanClass(cat) {
  if (!cat) return "";
  const words = cat.replace(/_review$/, "").split("_").map((w) => CLASS_WORDS[w] || w);
  const s = words.join(" ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function surgery() {
  const tz = ($("f-tz") && $("f-tz").value) || Intl.DateTimeFormat().resolvedOptions().timeZone;
  return { date: $("f-date").value || null, time: ($("f-start") && $("f-start").value) || null, tz };
}

function scope() {
  return { renalImpairment: !!($("f-renal") && $("f-renal").checked), outOfScope: !!($("f-outscope") && $("f-outscope").checked) };
}

function splitLines(text) {
  let lines = String(text || "").split(/\r?\n|;/).map((l) => l.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean);
  if (lines.length === 1 && lines[0].includes(",") && !/\d,\d/.test(lines[0])) lines = lines[0].split(",").map((l) => l.trim()).filter(Boolean);
  return lines.map((l) => l.slice(0, 200)).slice(0, MAX_MEDS);
}

async function sha256(text) {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch (e) { return null; }
}

function unfinalize() { state.finalized = null; }

function emit() { document.dispatchEvent(new CustomEvent("preop-meds-change")); }

// ---------- Identification ----------

async function checkMedications() {
  if (!state.loaded) return;
  const text = $("f-medlist").value;
  const lines = splitLines(text);
  const patientName = ($("f-patient") && $("f-patient").value) || "";
  const keys = [];
  for (const line of lines) {
    const key = normalizeText(line);
    if (keys.includes(key)) continue;
    keys.push(key);
    const risk = identifierRisk(line, patientName);
    const existing = state.entries.get(key);
    if (!existing || existing.privacy !== risk) {
      state.entries.set(key, {
        key, line, privacy: risk, ident: null, pending: true, attrs: {}, selectedRuleIds: null,
        decision: { status: "automated" }, lastDoseDate: null
      });
    }
  }
  for (const k of Array.from(state.entries.keys())) if (!keys.includes(k)) state.entries.delete(k);
  state.order = keys;
  state.checkedText = text;
  unfinalize();
  const pending = keys.map((k) => state.entries.get(k)).filter((e) => e.pending);
  if (!pending.length) { render(); return; }
  state.checking = true;
  render();
  let done = 0;
  for (const entry of pending) {
    try {
      entry.ident = await identifier.identify({ text: entry.line }, { offline: !!entry.privacy });
      if (entry.privacy) entry.ident.reviewReasons.unshift("Not sent to RxNorm because " + entry.privacy + ". Remove patient identifiers from the line.");
      state.rxnormOnline = entry.privacy ? state.rxnormOnline : entry.ident.rxnormStatus !== "unavailable";
    } catch (e) {
      entry.ident = null;
      entry.error = String(e && e.message || e);
    }
    entry.pending = false;
    done++;
    $("med-progress").textContent = "Checked " + done + " of " + pending.length + "…";
  }
  state.checking = false;
  $("med-progress").textContent = "";
  render();
}

async function reidentify(entry) {
  entry.pending = true;
  entry.selectedRuleIds = null;
  entry.decision = { status: "automated" };
  unfinalize();
  render();
  entry.ident = await identifier.identify({ text: entry.line }, { offline: !!entry.privacy });
  entry.pending = false;
  render();
}

// ---------- Evaluation ----------

function effectiveIdent(entry) {
  const ident = entry.ident;
  if (!ident || !entry.selectedRuleIds) return ident;
  return {
    ...ident, status: STATUS.IDENTIFIED, ruleIds: entry.selectedRuleIds.slice(),
    reviewReasons: ident.reviewReasons.filter((r) => !/formulation|disagree|more than one possible/i.test(r)),
    clinicianSelected: true
  };
}

function evaluateAll() {
  const ctx = { surgery: surgery(), scope: scope() };
  state.evaluations = state.order.map((k) => state.entries.get(k)).filter((e) => e && e.ident).map((entry) => {
    const ev = engine.evaluate(effectiveIdent(entry), entry.attrs, ctx);
    if (entry.selectedRuleIds) ev.notes.unshift("Formulation or rule chosen by clinician.");
    return { entry, ev };
  });
  state.instructions = buildPatientInstructions(state.evaluations.map(({ entry, ev }) => ({
    ev, decision: { ...entry.decision, attrs: entry.attrs, lastDoseDate: entry.lastDoseDate }
  })), ctx.surgery);
}

function printable(ev) {
  const comps = ev.governing ? ev.components.filter((c) => c.ruleId === ev.governing) : ev.components;
  if (!comps.length) return false;
  if (!ev.governing && ev.components.length > 1) return false;
  return comps.every((c) => !c.resolution.needsInput && ["hold", "abstain", "dose_adjust", "continue"].includes(c.resolution.action));
}

function blockers() {
  const out = [];
  if (!state.loaded) out.push(state.error ? "The medication rules could not be loaded." : "Loading medication rules…");
  const text = $("f-medlist").value.trim();
  if (!text) return out;
  if (state.checking) out.push("Checking medications…");
  else if (state.checkedText !== $("f-medlist").value) out.push("Click \u201CCheck medications\u201D for the current list.");
  for (const { entry, ev } of state.evaluations) {
    const d = entry.decision;
    const name = entry.line;
    const resolved = d.status === "overridden" || d.status === "acknowledged" || (d.status === "approved" && ev.group !== "unidentified");
    if ((ev.group === "review" || ev.group === "unidentified") && !resolved) out.push(name + ": needs clinician review.");
    if (d.status !== "overridden" && d.status !== "acknowledged") {
      for (const c of ev.components) {
        if (c.resolution.spec.type === "basal_insulin" && (ev.group !== "review" || d.status === "approved") && !entry.attrs.basalPercent) {
          out.push(name + ": choose the basal insulin percentage.");
        }
      }
    }
  }
  if (!$("f-date").value && state.evaluations.some(({ ev }) => ev.components.length)) out.push("Add the surgery date.");
  return out;
}

function warnings() {
  const out = [];
  const s = surgery();
  if (state.instructions) for (const f of state.instructions.staffFlags) out.push(f.name + ": " + f.text);
  const tbd = $("f-start-tbd") && $("f-start-tbd").checked ? " It is marked TBD." : "";
  if (state.instructions && state.instructions.fasting && !s.time) out.push("GLP-1 fasting times need the surgery start time." + tbd);
  if (state.evaluations.some(({ ev }) => ev.components.some((c) => c.resolution.spec.type === "hours")) && !s.time) out.push("Hour-based holds need the surgery start time to print a clock time." + tbd);
  return Array.from(new Set(out));
}

// ---------- Rendering ----------

function intervalText(ev, comp) {
  const r = comp.resolution;
  const t = comp.timing;
  if (r.action === "dose_adjust") {
    if (r.spec.type === "basal_insulin") return (r.dosePercentRange || [60, 80]).join("–") + "% of usual basal dose, evening before or morning of surgery";
    if (r.spec.type === "day_before_morning") return "50% of usual dose, morning of the day before; no later doses";
    if (r.spec.type === "dose_change_days") return "Reduce to " + r.targetDoseMg + " mg, " + t.relative.toLowerCase();
  }
  if (r.spec.type === "day_before_evening") return "Hold evening dose the day before and later doses";
  if (r.spec.type === "day_of_surgery") return r.scope === "prn_only" ? "Continue scheduled dose; hold PRN doses on day of surgery" : "Hold on day of surgery";
  return t.relative || "";
}

function lastDoseText(entry, comp) {
  if (entry.lastDoseDate) return formatDate(entry.lastDoseDate) + " (set by clinician)";
  const t = comp.timing;
  const r = comp.resolution;
  if (r.action === "continue" || r.action === "review") return "";
  if (r.spec.type === "dose_change_days") return t.changeStarts ? "Change starts " + formatDate(t.changeStarts) : (t.ambiguity ? "Not calculated" : "Add surgery date");
  if (r.spec.type === "basal_insulin") return "";
  if (t.lastDose) return t.lastDose.text + (t.lastDose.onOrBefore ? " or earlier" : "");
  if (t.ambiguity) return "Not calculated";
  if (r.spec.type === "while_npo") return "Last dose before fasting starts";
  return surgery().date ? "" : "Add surgery date";
}

function statusBadge(entry, ev) {
  const d = entry.decision;
  if (entry.pending) return h("span", { className: "badge b-pending", text: "Checking…" });
  if (d.status === "overridden") return h("span", { className: "badge b-clin", text: "Clinician override" });
  if (d.status === "acknowledged") return h("span", { className: "badge b-clin", text: "Acknowledged by clinician" });
  if (d.status === "approved") return h("span", { className: "badge b-clin", text: "Clinician approved" });
  if (ev.group === "unidentified") return h("span", { className: "badge b-alert", text: ev.ident.status === STATUS.AMBIGUOUS ? "Ambiguous: review" : "Not recognized" });
  if (ev.group === "review") return h("span", { className: "badge b-warn", text: "Needs review" });
  if (entry.selectedRuleIds) return h("span", { className: "badge b-clin", text: "Clinician-selected formulation" });
  return h("span", { className: "badge b-auto", text: "Automated" + (ev.draft ? " (draft rule)" : "") });
}

function sourceLine(comp) {
  const r = comp.rule;
  const pages = r.source_pages && r.source_pages.length ? ", p. " + r.source_pages.join(", ") : "";
  return comp.rule.generic_name + ": " + (SOURCE_LABEL[r.source] || r.source) + pages + (r.local_modification ? " (local modification: " + r.local_modification + ")" : "");
}

function detailsPanel(entry, ev) {
  const ident = ev.ident;
  const k = entry.key;
  const parts = [];

  const idLines = [];
  idLines.push("Method: " + ({ rxcui: "RxCUI", ndc: "NDC", rxnorm_name: "RxNorm name search", rxnorm_normalized: "RxNorm normalized name", rxnorm_approximate: "RxNorm approximate match (checked)", regex: "Name matching only (RxNorm did not confirm)", manual: "Clinician correction", manual_rxcui: "Clinician-entered RxCUI", none: "Not identified" }[ident.method] || ident.method || "") +
    (ident.confidence ? " · confidence: " + ident.confidence : ""));
  if (ident.productRxcui) idLines.push("RxNorm: " + ident.productName + " (RxCUI " + ident.productRxcui + ", " + ident.productTty + ")");
  if (ident.genericNames && ident.genericNames.length) idLines.push("Ingredients: " + ident.genericNames.join(" + ") + (ident.ingredientRxcuis && ident.ingredientRxcuis.length ? " (RxCUI " + ident.ingredientRxcuis.join(", ") + ")" : ""));
  if (ident.ownBrand) idLines.push("Brand: " + ident.ownBrand);
  const forms = ident.formulation && ident.formulation.doseForms || [];
  if (forms.length === 1) idLines.push("Formulation: " + forms[0]);
  else if (forms.length > 1) idLines.push("Formulations listed in RxNorm for this name: " + forms.join(", "));
  for (const n of ident.notes || []) idLines.push(n);
  parts.push(h("div", { className: "md-block" }, [h("p", { className: "md-h", text: "Identification" }), h("ul", {}, idLines.map((t) => h("li", { text: t })))]));

  if (ev.reviewReasons.length) {
    parts.push(h("div", { className: "md-block md-warn" }, [h("p", { className: "md-h", text: "Why review is needed" }), h("ul", {}, Array.from(new Set(ev.reviewReasons)).map((t) => h("li", { text: t })))]));
  }
  if (ev.components.length) {
    parts.push(h("div", { className: "md-block" }, [h("p", { className: "md-h", text: "Rules applied (library " + state.library.library_version + ")" }),
      h("ul", {}, ev.components.map((c) => h("li", {}, [h("strong", { text: c.ruleId }), " · " + sourceLine(c), c.rule.instructions ? h("span", { className: "md-rule", text: c.rule.instructions }) : null])))]));
  }
  if (ev.notes.length) parts.push(h("div", { className: "md-block" }, [h("p", { className: "md-h", text: "Notes" }), h("ul", {}, ev.notes.map((t) => h("li", { text: t })))]));

  // Ambiguous formulation or conflicting identification: choose per patient.
  const options = [];
  if (ident.variants && ident.variants.length) {
    const seen = new Set();
    for (const v of ident.variants) {
      const key = v.ruleIds.join(",");
      if (!key || seen.has(key)) continue;
      seen.add(key);
      options.push({ label: (v.doseForm || v.descriptor) + " → " + v.ruleIds.join(", "), ids: v.ruleIds });
    }
  }
  if (ident.conflict) {
    for (const [label, ids] of [["RxNorm", ident.conflict.rxnorm], ["Name match", ident.conflict.regex]]) {
      if (ids.length && !options.some((o) => o.ids.join(",") === ids.join(","))) options.push({ label: label + " → " + ids.join(", "), ids });
    }
  }
  if (ident.status === STATUS.AMBIGUOUS && options.length > 1 && !entry.selectedRuleIds) {
    parts.push(h("div", { className: "md-block" }, [h("p", { className: "md-h", text: "Choose what this patient takes" }),
      h("div", { className: "md-actions" }, options.map((o) => h("button", { type: "button", className: "btn btn-sm", "data-act": "choose", "data-key": k, "data-ids": o.ids.join(","), text: o.label })))]));
  }
  if (entry.selectedRuleIds) {
    parts.push(h("p", { className: "md-note" }, ["Clinician chose: " + entry.selectedRuleIds.join(", ") + " ", h("button", { type: "button", className: "linkish", "data-act": "unchoose", "data-key": k, text: "Undo" })]));
  }

  // Conditional inputs.
  const inputs = [];
  const candidates = engine.candidates(ident);
  for (const n of ev.needsInput) {
    const id = "mi-" + n.attr + "-" + cssKey(k);
    const sel = h("select", { id, "data-act": "attr", "data-key": k, "data-attr": n.attr }, [h("option", { value: "", text: "Choose…" })].concat(n.options.map(([v, l]) => h("option", { value: v, text: l }))));
    sel.value = entry.attrs[n.attr] || "";
    const cand = candidateHint(n.attr, candidates);
    inputs.push(h("div", { className: "field" }, [h("label", { for: id, text: n.label }), sel, cand ? h("span", { className: "hint", text: "From the entered text: " + cand + ". Confirm the actual regimen." }) : null]));
  }
  for (const c of ev.components) {
    if (c.resolution.spec.type === "basal_insulin") {
      const range = c.resolution.dosePercentRange || [60, 80];
      const pid = "mi-pct-" + cssKey(k), uid = "mi-units-" + cssKey(k);
      const sel = h("select", { id: pid, "data-act": "attr", "data-key": k, "data-attr": "basalPercent" }, [h("option", { value: "", text: "Choose…" })]);
      for (let p = range[0]; p <= range[1]; p += 5) sel.appendChild(h("option", { value: String(p), text: p + "%" }));
      sel.value = entry.attrs.basalPercent ? String(entry.attrs.basalPercent) : "";
      const units = h("input", { id: uid, type: "number", min: "1", max: "500", step: "0.5", inputmode: "decimal", "data-act": "attr", "data-key": k, "data-attr": "basalUnits" });
      units.value = entry.attrs.basalUnits || "";
      inputs.push(h("div", { className: "field-row" }, [
        h("div", { className: "field" }, [h("label", { for: pid, text: "Basal dose (" + range.join("–") + "% per rule)" }), sel]),
        h("div", { className: "field" }, [h("label", { for: uid, text: "Usual dose, units (optional)" }), units])
      ]));
    }
    if (c.timing.ambiguity && ["hold", "abstain"].includes(c.resolution.action) && c.resolution.spec.type === "days") {
      const did = "mi-last-" + cssKey(k);
      const inp = h("input", { id: did, type: "date", "data-act": "lastdose", "data-key": k });
      inp.value = entry.lastDoseDate || "";
      inputs.push(h("div", { className: "field" }, [h("label", { for: did, text: "Last dose date (clinician-set, optional)" }), inp,
        h("span", { className: "hint", text: c.timing.ambiguity })]));
    }
  }
  if (inputs.length) parts.push(h("div", { className: "md-block md-inputs" }, [h("p", { className: "md-h", text: "Details needed" })].concat(inputs)));

  // Decision controls.
  const d = entry.decision;
  const decision = [];
  if (d.status === "automated") {
    const canApprove = ev.group !== "unidentified" && printable(ev);
    if (canApprove && ev.group !== "no_rule") decision.push(h("button", { type: "button", className: "btn btn-sm btn-primary", "data-act": "approve", "data-key": k, text: "Approve recommendation" }));
    if (ev.group === "review" || ev.group === "unidentified") {
      decision.push(h("button", { type: "button", className: "btn btn-sm", "data-act": "ack", "data-key": k, text: "Acknowledge: patient asks the prescriber" }));
    }
  } else {
    decision.push(h("button", { type: "button", className: "btn btn-sm", "data-act": "reset", "data-key": k, text: d.status === "approved" ? "Undo approval" : "Remove " + (d.status === "overridden" ? "override" : "acknowledgment") }));
  }
  parts.push(h("div", { className: "md-block" }, [h("p", { className: "md-h", text: "Clinician decision" }), h("div", { className: "md-actions" }, decision),
    d.status === "overridden" ? h("p", { className: "md-note", text: "Override: " + overrideSummary(d.override) + ". Reason: " + d.override.reason + "." }) : null,
    d.status === "acknowledged" ? h("p", { className: "md-note", text: "Printed: \u201C" + d.override.text + "\u201D" }) : null]));

  parts.push(overrideForm(entry));
  parts.push(correctionForm(entry));
  return h("div", { className: "md-panel" }, parts);
}

function candidateHint(attr, c) {
  if (attr === "aspirinDose" && c.aspirinDose) return c.aspirinDose + " mg";
  if (attr === "enoxaparinRegimen" && c.enoxaparinFrequency) return c.enoxaparinFrequency.replace("_", " ");
  if (attr === "ibandronateRoute" && c.ibandronateRoute) return c.ibandronateRoute;
  if (attr === "opioidSchedule" && c.opioidSchedule) return "as needed (PRN)";
  return null;
}

function overrideSummary(o) {
  if (!o) return "";
  if (o.action === "continue") return "no change (continue)";
  return "custom instruction \u201C" + o.text + "\u201D" + (o.date ? " on " + formatDate(o.date) : "");
}

function cssKey(k) { return k.replace(/[^a-z0-9]+/g, "-").slice(0, 40) + "-" + (k.length % 97); }

function overrideForm(entry) {
  const k = entry.key, c = cssKey(k);
  const sel = h("select", { id: "ov-act-" + c, "data-key": k }, [
    h("option", { value: "continue", text: "No change: patient continues it" }),
    h("option", { value: "custom", text: "Custom instruction (printed)" })
  ]);
  return h("details", { className: "md-sub" }, [
    h("summary", { text: "Override the recommendation" }),
    h("div", { className: "field" }, [h("label", { for: "ov-act-" + c, text: "Instead" }), sel]),
    h("div", { className: "field" }, [h("label", { for: "ov-text-" + c, text: "Instruction for the patient" }), h("input", { id: "ov-text-" + c, type: "text", maxlength: "240", placeholder: "For example: Take your last dose on Friday morning." })]),
    h("div", { className: "field" }, [h("label", { for: "ov-date-" + c, text: "Date (optional; places it in the timeline)" }), h("input", { id: "ov-date-" + c, type: "date" })]),
    h("div", { className: "field" }, [h("label", { for: "ov-reason-" + c, text: "Reason (required, kept in the audit record)" }), h("input", { id: "ov-reason-" + c, type: "text", maxlength: "240" })]),
    h("button", { type: "button", className: "btn btn-sm", "data-act": "override", "data-key": k, text: "Save override" }),
    h("p", { className: "md-err", id: "ov-err-" + c, role: "status" })
  ]);
}

function correctionForm(entry) {
  const k = entry.key, c = cssKey(k);
  const sel = h("select", { id: "cx-kind-" + c }, [
    h("option", { value: "rule_ids", text: "It is a medication in the rules library" }),
    h("option", { value: "no_rule", text: "Identified; no rule in the library applies" }),
    h("option", { value: "rxcui", text: "Use this RxCUI" })
  ]);
  const has = entry.ident && entry.ident.correction;
  return h("details", { className: "md-sub" }, [
    h("summary", { text: "Correct the identification" }),
    h("p", { className: "hint", text: "Saved on this computer for this exact medication text (no patient information), and used for future patients." }),
    has ? h("p", { className: "md-note" }, ["A saved correction is in use. ", h("button", { type: "button", className: "linkish", "data-act": "uncorrect", "data-key": k, text: "Remove it" })]) : null,
    h("div", { className: "field" }, [h("label", { for: "cx-kind-" + c, text: "Correction" }), sel]),
    h("div", { className: "field" }, [h("label", { for: "cx-val-" + c, text: "Rule, generic name, or RxCUI" }), h("input", { id: "cx-val-" + c, type: "text", list: "rule-options", maxlength: "120", placeholder: "Start typing a medication" })]),
    h("div", { className: "field" }, [h("label", { for: "cx-reason-" + c, text: "Reason (required)" }), h("input", { id: "cx-reason-" + c, type: "text", maxlength: "240" })]),
    h("button", { type: "button", className: "btn btn-sm", "data-act": "correct", "data-key": k, text: "Save correction" }),
    h("p", { className: "md-err", id: "cx-err-" + c, role: "status" })
  ]);
}

function row(entry, ev, open) {
  const comps = ev.governing ? ev.components.filter((c) => c.ruleId === ev.governing) : ev.components;
  const gov = comps[0];
  const name = ev.components.length || (ev.ident.genericNames || []).length ? displayName(ev) : "";
  const d = entry.decision;
  let action, interval = "", last = "";
  if (d.status === "overridden") action = d.override.action === "continue" ? "Continue (override)" : "Custom (override)";
  else if (ev.group === "unidentified") action = "Identify";
  else if (!gov) action = ev.group === "no_rule" ? "No rule" : "Review";
  else if (!ev.governing && ev.components.length > 1) action = "Review";
  else action = ACTION_LABEL[gov.resolution.action] || gov.resolution.action;
  if (gov && d.status !== "overridden") {
    interval = Array.from(new Set(comps.map((c) => intervalText(ev, c)).filter(Boolean))).join("; ");
    last = Array.from(new Set(comps.map((c) => lastDoseText(entry, c)).filter(Boolean))).join("; ");
  }
  const extra = [];
  if (gov && gov.rule.instructions) extra.push(gov.rule.instructions);
  if (ev.labs.length) extra.push("Lab: " + ev.labs.map((l) => l.test + " within " + l.within_hours_before_surgery + " h before surgery, " + l.operator + " " + l.value).join("; "));
  if (ev.fasting) extra.push("GLP-1 fasting: clear liquids only >" + ev.fasting.clear_liquids_only_hours + " h, strict NPO >" + ev.fasting.strict_npo_hours + " h before surgery.");
  if (ev.group === "unidentified" || ev.group === "review") extra.unshift(Array.from(new Set(ev.reviewReasons))[0] || "");
  const classes = Array.from(new Set(ev.components.map((c) => humanClass(c.rule.category)))).join(", ");
  const rid = "md-" + cssKey(entry.key);
  const tr = h("tr", { className: "mr g-" + ev.group + (d.status !== "automated" ? " decided" : "") }, [
    h("td", { "data-label": "Medication" }, [h("button", { type: "button", className: "mr-toggle", "aria-expanded": open ? "true" : "false", "aria-controls": rid, "data-act": "toggle", "data-key": entry.key, text: entry.line })]),
    h("td", { "data-label": "Generic (brand)", text: name }),
    h("td", { "data-label": "Class", text: classes }),
    h("td", { "data-label": "Action" }, [h("span", { className: "act act-" + (gov ? gov.resolution.action : "review"), text: action })]),
    h("td", { "data-label": "Interval or adjustment", text: interval }),
    h("td", { "data-label": "Last dose", className: last === "Not calculated" ? "warn-cell" : "", text: last }),
    h("td", { "data-label": "Additional instructions", className: "small", text: extra.filter(Boolean).join(" ") }),
    h("td", { "data-label": "Review status" }, [statusBadge(entry, ev)])
  ]);
  const detail = h("tr", { className: "mr-detail", id: rid, hidden: !open }, [h("td", { colspan: "8" }, [open ? detailsPanel(entry, ev) : null])]);
  return [tr, detail];
}

const openRows = new Set();

function table(rows, caption) {
  return h("div", { className: "mt-wrap" }, [h("table", { className: "med-table" }, [
    h("caption", { className: "sr-only", text: caption }),
    h("thead", {}, [h("tr", {}, ["Medication (as entered)", "Generic (brand)", "Class", "Action", "Interval or adjustment", "Last dose", "Additional instructions", "Review status"].map((t) => h("th", { scope: "col", text: t })))]),
    h("tbody", {}, rows)
  ])]);
}

function render() {
  const groupsEl = $("med-groups");
  if (!groupsEl) return;
  if (state.loaded) evaluateAll();
  const panel = $("med-panel");
  const hasLines = state.order.length > 0;
  panel.hidden = !hasLines;
  groupsEl.textContent = "";

  const buckets = { hold: [], dose_adjust: [], labs_fasting: [], review: [], unidentified: [], reconcile: [] };
  const pendingRows = [];
  for (const key of state.order) {
    const entry = state.entries.get(key);
    if (!entry) continue;
    if (entry.pending || !entry.ident) {
      pendingRows.push(h("li", { text: entry.line + (entry.error ? " — error: " + entry.error : " — checking…") }));
    }
  }
  for (const item of state.evaluations) {
    const { entry, ev } = item;
    const d = entry.decision;
    let g = ev.group;
    if (d.status === "overridden" && d.override.action === "continue") g = "reconcile";
    else if (g === "continue" || g === "no_rule") g = "reconcile";
    buckets[g].push(item);
    if ((ev.labs.length || ev.fasting) && g !== "labs_fasting") buckets.labs_fasting.push(item);
  }
  if (pendingRows.length) groupsEl.appendChild(h("ul", { className: "med-pending" }, pendingRows));

  const order = [["hold", GROUPS.hold], ["dose_adjust", GROUPS.dose_adjust], ["labs_fasting", GROUPS.labs_fasting], ["review", GROUPS.review], ["unidentified", GROUPS.unidentified]];
  for (const [g, title] of order) {
    const items = buckets[g];
    if (!items.length) continue;
    const rows = items.flatMap(({ entry, ev }) => row(entry, ev, openRows.has(g + "|" + entry.key) ? true : false).map((r, i) => {
      if (i === 0) r.querySelector("[data-act=toggle]").setAttribute("data-group", g);
      return r;
    }));
    groupsEl.appendChild(h("section", { className: "mg mg-" + g, "aria-label": title }, [h("h3", {}, [title, h("span", { className: "count", text: String(items.length) })]), table(rows, title)]));
  }
  const rec = buckets.reconcile;
  if (rec.length) {
    const rows = rec.flatMap(({ entry, ev }) => row(entry, ev, openRows.has("reconcile|" + entry.key)).map((r, i) => {
      if (i === 0) r.querySelector("[data-act=toggle]").setAttribute("data-group", "reconcile");
      return r;
    }));
    const det = h("details", { className: "mg mg-reconcile", id: "med-reconcile" }, [
      h("summary", {}, ["Reconciliation: no change under the rules, or no rule in the library", h("span", { className: "count", text: String(rec.length) })]),
      h("p", { className: "hint", text: "No rule in the library is not a determination that a medication is safe to continue. Reconcile these with the prescriber as usual. They are not listed in the patient's plan." }),
      table(rows, "Reconciliation")
    ]);
    if (openRows.has("reconcile-open")) det.open = true;
    groupsEl.appendChild(det);
  }

  renderStatus();
  renderFinalize();
  renderSummary();
  emit();
}

function renderSummary() {
  const el = $("med-summary");
  if (!el) return;
  el.textContent = "";
  if (!state.loaded) { el.appendChild(h("p", { className: state.error ? "staff-warn" : "hint", text: state.error || "Loading medication rules…" })); return; }
  if (!state.order.length) return;
  const counts = {};
  for (const { entry, ev } of state.evaluations) {
    const g = entry.decision.status === "overridden" && entry.decision.override.action === "continue" ? "continue" : ev.group;
    counts[g] = (counts[g] || 0) + 1;
  }
  const parts = [["hold", "to stop"], ["dose_adjust", "dose change"], ["review", "need review"], ["unidentified", "not recognized"], ["continue", "no change"], ["no_rule", "no rule"]]
    .filter(([g]) => counts[g]).map(([g, l]) => counts[g] + " " + l);
  el.appendChild(h("p", {}, [state.order.length + " medications: " + (parts.join(", ") || "checking…") + ". ", h("a", { href: "#med-panel", text: "Open the medication review" })]));
  if (state.finalized) el.appendChild(h("p", { className: "ok-note", text: "Finalized by " + state.finalized.by + "." }));
}

function renderStatus() {
  const el = $("med-status");
  if (!el || !state.library) return;
  el.textContent = "";
  const lib = state.library;
  el.appendChild(h("span", { className: "pill", text: "Rules " + lib.library_version + " · " + (state.sha256 ? "SHA-256 " + state.sha256.slice(0, 12) : "hash unavailable") }));
  el.appendChild(h("span", { className: "pill pill-warn", title: lib.status, text: lib.status === "DRAFT_CLINICAL_VALIDATION_REQUIRED" ? "Library status: draft, clinical validation required" : "Library status: " + lib.status }));
  el.appendChild(h("span", { className: "pill" + (state.rxnormOnline === false ? " pill-warn" : ""), text: state.rxnormOnline === false ? "RxNorm offline: cache and name matching only" : "RxNorm " + (state.rxnormVersion || "") }));
}

function renderFinalize() {
  const b = blockers();
  const w = warnings();
  const reasonEl = $("med-finalize-reason");
  reasonEl.textContent = "";
  if (state.finalized) {
    reasonEl.appendChild(h("p", { className: "ok-note", text: "Finalized by " + state.finalized.by + " at " + new Date(state.finalized.at).toLocaleString() + ". Any change will require finalizing again." }));
  } else if (b.length) {
    reasonEl.appendChild(h("p", { className: "staff-warn", text: "Before finalizing:" }));
    reasonEl.appendChild(h("ul", { className: "staff-notes" }, b.map((t) => h("li", { text: t }))));
  }
  if (w.length) {
    reasonEl.appendChild(h("p", { className: "hint", text: "Check before printing (not blocking):" }));
    reasonEl.appendChild(h("ul", { className: "staff-notes" }, w.map((t) => h("li", { text: t }))));
  }
  const reviewer = $("f-reviewer").value.trim();
  $("med-finalize").disabled = !!state.finalized || b.length > 0 || !reviewer;
  $("med-finalize").textContent = state.finalized ? "Finalized" : "Finalize medication plan";
  if (!state.finalized && !b.length && !reviewer) reasonEl.appendChild(h("p", { className: "hint", text: "Enter the reviewing clinician to finalize." }));
}

// ---------- Actions ----------

function entryFor(key) { return state.entries.get(key); }

function onClick(e) {
  const btn = e.target.closest("[data-act]");
  if (!btn || btn.tagName === "SELECT" || btn.tagName === "INPUT") return;
  const key = btn.getAttribute("data-key");
  const entry = key ? entryFor(key) : null;
  const c = key ? cssKey(key) : "";
  const reviewer = $("f-reviewer").value.trim() || null;
  switch (btn.getAttribute("data-act")) {
    case "toggle": {
      const g = btn.getAttribute("data-group");
      const id = g + "|" + key;
      if (openRows.has(id)) openRows.delete(id); else openRows.add(id);
      if (g === "reconcile") openRows.add("reconcile-open");
      render();
      const again = document.querySelector('[data-act=toggle][data-key="' + CSS.escape(key) + '"][data-group="' + g + '"]');
      if (again) again.focus();
      return;
    }
    case "choose":
      entry.selectedRuleIds = btn.getAttribute("data-ids").split(",");
      break;
    case "unchoose":
      entry.selectedRuleIds = null;
      break;
    case "approve":
      entry.decision = { status: "approved", by: reviewer, at: new Date().toISOString() };
      break;
    case "ack":
      entry.decision = { status: "acknowledged", by: reviewer, at: new Date().toISOString(),
        override: { action: "custom", text: "Ask the doctor who prescribes this medicine what to do with it before surgery, and tell your surgery team.", reason: "Acknowledged for prescriber follow-up" } };
      break;
    case "reset":
      entry.decision = { status: "automated" };
      break;
    case "override": {
      const act = $("ov-act-" + c).value;
      const text = $("ov-text-" + c).value.trim();
      const reason = $("ov-reason-" + c).value.trim();
      const date = $("ov-date-" + c).value || null;
      const err = $("ov-err-" + c);
      if (!reason) { err.textContent = "Enter a reason for the override."; return; }
      if (act === "custom" && !text) { err.textContent = "Enter the instruction to print."; return; }
      entry.decision = { status: "overridden", by: reviewer, at: new Date().toISOString(), override: { action: act, text: act === "custom" ? text : "", date: act === "custom" ? date : null, reason } };
      break;
    }
    case "correct": {
      const kind = $("cx-kind-" + c).value;
      const val = $("cx-val-" + c).value.trim();
      const reason = $("cx-reason-" + c).value.trim();
      const err = $("cx-err-" + c);
      if (!reason) { err.textContent = "Enter a reason for the correction."; return; }
      const correction = { key: entry.ident.normalized, kind, reason, by: reviewer };
      if (kind === "rule_ids") {
        const id = (/\[([a-z0-9_]+)\]\s*$/.exec(val) || [])[1] || val;
        if (!engine.rules.has(id)) { err.textContent = "Choose a medication from the list."; return; }
        correction.ruleIds = [id];
        correction.genericNames = [engine.rules.get(id).generic_name];
      } else if (kind === "no_rule") {
        if (!val) { err.textContent = "Enter the generic name."; return; }
        correction.genericName = val;
      } else {
        if (!/^\d{1,9}$/.test(val)) { err.textContent = "Enter a numeric RxCUI."; return; }
        correction.rxcui = val;
      }
      cache.putCorrection(correction).then(() => reidentify(entry));
      return;
    }
    case "uncorrect":
      cache.deleteCorrection(entry.ident.normalized).then(() => reidentify(entry));
      return;
    default:
      return;
  }
  unfinalize();
  render();
}

function onChange(e) {
  const t = e.target;
  const act = t.getAttribute && t.getAttribute("data-act");
  if (!act) return;
  const entry = entryFor(t.getAttribute("data-key"));
  if (!entry) return;
  if (act === "attr") {
    const attr = t.getAttribute("data-attr");
    const v = t.value;
    entry.attrs[attr] = attr === "basalPercent" || attr === "basalUnits" ? (v ? Number(v) : null) : (v || null);
  } else if (act === "lastdose") {
    entry.lastDoseDate = t.value || null;
  } else return;
  unfinalize();
  render();
}

function finalize() {
  const by = $("f-reviewer").value.trim();
  if (!by || blockers().length) return;
  state.finalized = { by, at: new Date().toISOString(), sha256: state.sha256, version: state.library.library_version };
  for (const { entry } of state.evaluations) if (entry.decision.status !== "automated" && !entry.decision.by) entry.decision.by = by;
  render();
}

export function auditRecord() {
  const s = surgery();
  return {
    record: "Pre-op medication plan audit record",
    generatedAt: new Date().toISOString(),
    note: "Contains no patient name. Store with the patient's chart according to clinic policy.",
    rulesLibrary: { version: state.library.library_version, schemaVersion: state.library.schema_version, sha256: state.sha256, status: state.library.status, timingConventions: state.library.timing_conventions },
    rxnorm: { version: state.rxnormVersion, online: state.rxnormOnline },
    surgery: s,
    scope: scope(),
    finalized: state.finalized,
    medications: state.evaluations.map(({ entry, ev }) => ({
      original: entry.line,
      normalized: ev.ident.normalized,
      notSentToRxNorm: entry.privacy || null,
      identification: {
        status: ev.ident.status, method: ev.ident.method, confidence: ev.ident.confidence, rxnormStatus: ev.ident.rxnormStatus,
        productRxcui: ev.ident.productRxcui || null, productName: ev.ident.productName || null, ingredients: ev.ident.genericNames || [],
        ingredientRxcuis: ev.ident.ingredientRxcuis || [], formulation: ev.ident.formulation || null, correction: ev.ident.correction || null,
        clinicianSelectedRuleIds: entry.selectedRuleIds
      },
      rules: ev.components.map((c) => ({ id: c.ruleId, source: c.rule.source, sourcePages: c.rule.source_pages || [], action: c.rule.action, resolvedAction: c.resolution.action, timing: c.timing.relative, lastDose: c.timing.lastDose ? c.timing.lastDose.text : null, timingFlag: c.timing.ambiguity })),
      combinations: ev.combinations.map((c) => c.id),
      automatedRecommendation: { group: ev.group, governingRule: ev.governing, reviewReasons: Array.from(new Set(ev.reviewReasons)), notes: ev.notes },
      attributes: entry.attrs,
      clinicianLastDoseDate: entry.lastDoseDate,
      decision: entry.decision
    })),
    patientInstructions: state.instructions
  };
}

function downloadAudit() {
  const blob = new Blob([JSON.stringify(auditRecord(), null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "preop-medication-audit-" + new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-") + ".json";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

async function renderCache() {
  const el = $("med-cache-stats");
  if (!el || !cache) return;
  const s = await cache.stats();
  el.textContent = s.identifications + " cached RxNorm lookups, " + s.corrections + " saved corrections (" + (s.persistent ? "stored in this browser" : "memory only; lost on reload") + ").";
}

// ---------- Public API for app.js ----------

window.PreopMeds = {
  state() {
    return {
      loaded: state.loaded, error: state.error, hasList: !!$("f-medlist").value.trim(),
      finalized: state.finalized, blockers: blockers(), instructions: state.instructions,
      library: state.library ? { version: state.library.library_version, status: state.library.status, sha256: state.sha256 } : null,
      rxnormVersion: state.rxnormVersion, diabetes: state.evaluations.some(({ ev, entry }) => ev.diabetes && entry.decision.status !== "overridden")
    };
  },
  reset() {
    state.entries.clear();
    state.order = [];
    state.checkedText = null;
    state.finalized = null;
    openRows.clear();
    for (const id of ["f-renal", "f-outscope"]) if ($(id)) $(id).checked = false;
    render();
  }
};

// ---------- Init ----------

async function init() {
  const tzSel = $("f-tz");
  if (tzSel) {
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const want = tzSel.getAttribute("data-want") || local;
    for (const z of [local, want]) {
      if (z && ![...tzSel.options].some((o) => o.value === z)) tzSel.insertBefore(h("option", { value: z, text: z + (z === local ? " (this computer)" : "") }), tzSel.firstChild);
    }
    tzSel.value = want;
  }
  try {
    const res = await fetch(RULES_URL, { cache: "no-cache" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const text = await res.text();
    const library = JSON.parse(text);
    const validation = validateLibrary(library);
    state.validation = validation;
    if (validation.errors.length) throw new Error("The rules library failed validation: " + validation.errors.slice(0, 3).join("; "));
    state.library = library;
    state.sha256 = await sha256(text);
    matcher = new RegexMatcher(library);
    engine = new RulesEngine(library);
    cache = new RxNormCache(createStore());
    client = new RxNormClient({ fetch: window.fetch.bind(window) });
    identifier = new MedicationIdentifier({ client, cache, matcher });
    state.loaded = true;
    const dl = $("rule-options");
    for (const r of library.rules) dl.appendChild(h("option", { value: r.generic_name + " — " + humanClass(r.category) + " [" + r.id + "]" }));
    client.version().then((v) => { state.rxnormVersion = v; identifier.rxnormVersion = v; state.rxnormOnline = true; renderStatus(); emit(); })
      .catch(() => { state.rxnormOnline = false; renderStatus(); });
  } catch (e) {
    state.error = "Medication rules could not be loaded (" + (e && e.message || e) + "). Open this page from a web server (see README), not as a file.";
  }
  renderCache();

  let timer = null;
  $("f-medlist").addEventListener("input", () => {
    unfinalize();
    clearTimeout(timer);
    timer = setTimeout(checkMedications, 1500);
    render();
  });
  $("f-medlist").addEventListener("blur", () => { clearTimeout(timer); if (state.checkedText !== $("f-medlist").value) checkMedications(); });
  $("med-check").addEventListener("click", () => { clearTimeout(timer); checkMedications(); });
  for (const id of ["f-date", "f-start", "f-tz", "f-renal", "f-outscope"]) {
    const el = $(id);
    if (el) el.addEventListener("change", () => { unfinalize(); render(); });
    if (el && el.type !== "checkbox") el.addEventListener("input", () => { unfinalize(); render(); });
  }
  $("f-patient").addEventListener("change", () => { if (state.order.length) { state.checkedText = null; checkMedications(); } });
  $("med-groups").addEventListener("click", onClick);
  $("med-groups").addEventListener("change", onChange);
  $("med-groups").addEventListener("toggle", (e) => { if (e.target.id === "med-reconcile") { if (e.target.open) openRows.add("reconcile-open"); else openRows.delete("reconcile-open"); } }, true);
  $("f-reviewer").addEventListener("input", () => { unfinalize(); renderFinalize(); emit(); });
  $("med-finalize").addEventListener("click", finalize);
  $("med-audit").addEventListener("click", downloadAudit);
  $("med-cache-clear").addEventListener("click", async () => { await cache.clearIdentifications(); renderCache(); });
  if ($("f-medlist").value.trim()) checkMedications();
  render();
}

init();
