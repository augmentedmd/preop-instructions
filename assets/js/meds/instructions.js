// Patient-facing medication instructions built from evaluated medications and
// clinician decisions. Only medications that need a change are included.

import { addDays, daysBetween, formatDate, formatInstant, plural, labWindow, fastingTimes } from "./schedule.js";

const SUPPLEMENT = /^supplement/;

function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

export function displayName(ev) {
  const ident = ev.ident;
  const comps = ev.components || [];
  const text = (ident.normalized || "").toLowerCase();
  const brandsFromRules = comps.flatMap((c) => c.rule.brand_names || []).concat((ev.combinations || []).flatMap((c) => c.brand_names || []));
  const allBrands = brandsFromRules.concat(ident.brandNames || []);
  const inText = allBrands.filter((b) => b && new RegExp("(?<![a-z0-9])" + b.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![a-z0-9])").test(text))
    .sort((a, b) => b.length - a.length)[0];
  let generic;
  const specific = comps.filter((c) => !c.rule.fallback_only);
  if (specific.length === 1 && !(ident.genericNames && ident.genericNames.length > 1)) generic = specific[0].rule.generic_name;
  else if (ident.genericNames && ident.genericNames.length) generic = ident.genericNames.join(" / ");
  else if (specific.length) generic = specific.map((c) => c.rule.generic_name).join(" / ");
  else generic = ident.original;
  // A brand is shown only when the entry names it or RxNorm resolved a branded product;
  // a generic entry is not given an arbitrary brand.
  let brand = inText || ident.ownBrand || null;
  if (brand && generic.toLowerCase().includes(brand.toLowerCase())) brand = null;
  return brand ? generic + " (" + brand + ")" : generic;
}

function slot(order, date, surgeryDate, fallbackLabel) {
  if (order === 0) return { key: "d0", order: 0, label: "Morning of surgery", sub: surgeryDate ? formatDate(surgeryDate, "long") : "" };
  if (date && surgeryDate) {
    const n = daysBetween(date, surgeryDate);
    if (n === 1) return { key: "d1:" + order, order: Math.max(order, 1), label: "Day before surgery", sub: formatDate(date, "long") };
    return { key: "date:" + date, order: n, label: plural(n, "day") + " before surgery", sub: formatDate(date, "long") };
  }
  return { key: "rel:" + fallbackLabel, order, label: fallbackLabel, sub: "" };
}

// Patient-facing sentences for one component under its resolution and timing.
export function componentInstruction(name, comp, surgery, attrs = {}, manualLastDose = null) {
  const r = comp.resolution;
  const t = comp.timing;
  const s = r.spec;
  const D = surgery && surgery.date;
  const out = { section: "timeline", slot: null, text: "", staffFlags: [] };

  if (manualLastDose && (r.action === "hold" || r.action === "abstain")) {
    const first = addDays(manualLastDose, 1);
    out.slot = slot(D ? daysBetween(first, D) : t.sortDays, first, D, "");
    out.text = "Stop " + name + ". Take your last dose on " + formatDate(manualLastDose, "long") + ".";
    out.staffFlags.push("Last-dose date entered by clinician.");
    return out;
  }

  if (r.action === "hold" || r.action === "abstain") {
    const verb = r.action === "abstain" ? "Do not use " : "Stop ";
    switch (s.type) {
      case "days":
        if (s.unit === "daily_doses") {
          out.slot = slot(s.n, t.firstWithheld, D, "Skip the " + plural(s.n, "daily dose") + " before surgery");
          out.text = verb + name + ". Skip your last " + plural(s.n, "daily dose") + " before surgery" +
            (t.lastDose ? ": take your last dose on " + formatDate(t.lastDose.date, "long") + "." : ".");
        } else if (t.calculable) {
          out.slot = slot(daysBetween(t.firstWithheld, D), t.firstWithheld, D, "");
          out.text = verb + name + ". Take your last dose " + (t.lastDose.onOrBefore ? "no later than " : "on ") + formatDate(t.lastDose.date, "long") + ".";
        } else {
          const label = plural(s.n, "day") + " before surgery";
          out.slot = slot(s.n + (s.comparator === ">" ? 0.5 : 0), null, null, (s.comparator === ">" ? "More than " : s.comparator === ">=" ? "At least " : "") + label);
          out.text = verb + name + " " + (s.comparator === ">" ? "more than " : s.comparator === ">=" ? "at least " : "") + label + ".";
          if (t.ambiguity) out.staffFlags.push(t.ambiguity);
        }
        break;
      case "hours":
        if (t.calculable) {
          out.slot = slot(daysBetween(t.lastDose.date, D) || 0, t.lastDose.date, D, "");
          if (daysBetween(t.lastDose.date, D) === 0) out.slot = slot(0, D, D, "");
          out.text = verb + name + " " + plural(s.n, "hour") + " before surgery. " + (r.action === "abstain" ? "Last use " : "Last dose ") +
            (s.comparator === ">" ? "before " : "no later than ") + formatInstant(t.lastDose.instant, surgery.tz) + ".";
        } else {
          out.slot = slot(s.n / 24, null, null, plural(s.n, "hour") + " before surgery");
          out.text = verb + name + " " + (s.comparator === ">" ? "more than " : "") + plural(s.n, "hour") + " before your surgery start time.";
          if (t.ambiguity) out.staffFlags.push(t.ambiguity);
        }
        break;
      case "morning_of_surgery":
        out.slot = slot(0, D, D, "Morning of surgery");
        out.text = "Do not take " + name + " on the morning of surgery." + (t.lastDose ? " Your last dose is the day before (" + formatDate(t.lastDose.date) + ")." : "");
        break;
      case "while_npo":
        out.slot = slot(0, D, D, "Morning of surgery");
        out.text = "Do not take " + name + " while you are fasting before surgery.";
        break;
      case "day_of_surgery":
        out.slot = slot(0, D, D, "Morning of surgery");
        out.text = r.scope === "prn_only"
          ? "Take your usual scheduled dose of " + name + ". Do not take extra as-needed (breakthrough) doses on the day of surgery."
          : "Do not take " + name + " on the day of surgery.";
        break;
      case "months":
        out.slot = slot(30, null, null, "1 month before surgery");
        out.text = "Stop " + name + " about 1 month before surgery, as arranged with your prescriber.";
        out.staffFlags.push(t.ambiguity);
        break;
      case "day_before_evening":
        out.slot = slot(1, D ? addDays(D, -1) : null, D, "Day before surgery");
        out.text = "Take your usual morning dose of " + name + " the day before surgery. Skip the evening dose, and take no more doses before surgery.";
        break;
      default:
        out.section = "special";
        out.text = cap(name) + ": " + (comp.rule.instructions || "follow your care team's instructions.");
    }
    return out;
  }

  if (r.action === "dose_adjust") {
    switch (s.type) {
      case "basal_insulin": {
        out.section = "insulin";
        const pct = attrs.basalPercent;
        const units = attrs.basalUnits;
        const range = r.dosePercentRange || [60, 80];
        const amount = pct ? pct + "% of your usual dose" + (units ? " (" + Math.round(units * pct / 100 * 2) / 2 + " units instead of " + units + " units)" : "")
          : range[0] + "–" + range[1] + "% of your usual dose";
        out.text = "The evening before or the morning of surgery (at your usual time), take " + amount + " of " + name + ". Do not skip it completely.";
        if (!pct) out.staffFlags.push("Choose the exact percentage (" + range[0] + "–" + range[1] + "%).");
        break;
      }
      case "day_before_morning":
        out.slot = slot(1, D ? addDays(D, -1) : null, D, "Day before surgery");
        out.text = "On the morning of the day before surgery, take half (50%) of your usual dose of " + name + ". Take no more doses before surgery.";
        break;
      case "dose_change_days":
        if (t.calculable) {
          out.slot = slot(daysBetween(t.changeStarts, D), t.changeStarts, D, "");
          out.text = "Starting " + formatDate(t.changeStarts, "long") + ", take " + r.targetDoseMg + " mg of " + name + " instead of your usual dose.";
        } else {
          out.slot = slot(s.n, null, null, plural(s.n, "day") + " before surgery");
          out.text = "Change " + name + " to " + r.targetDoseMg + " mg a day starting " + plural(s.n, "day") + " before surgery.";
          if (t.ambiguity) out.staffFlags.push(t.ambiguity);
        }
        break;
      default:
        out.section = "special";
        out.text = cap(name) + ": " + (comp.rule.instructions || "");
    }
    return out;
  }
  return null;
}

// entries: [{ ev, decision }]. decision: { status, override, attrs, lastDoseDate }
export function buildPatientInstructions(entries, surgery) {
  const slots = new Map();
  const insulin = [];
  const labs = [];
  const special = [];
  let fasting = null;
  let diabetes = false;
  const staffFlags = [];
  const supplements = new Map();

  const addToSlot = (sl, text, key) => {
    if (!slots.has(sl.key)) slots.set(sl.key, { ...sl, items: [] });
    slots.get(sl.key).items.push({ text, key });
  };

  for (const { ev, decision } of entries) {
    const d = decision || {};
    const name = displayName(ev);
    const ov = d.override;
    if (ov) {
      if (ov.action === "continue" || ov.action === "no_change") continue;
      if (ov.text) {
        if (ov.date && surgery.date) addToSlot(slot(daysBetween(ov.date, surgery.date), ov.date, surgery.date, ""), cap(name) + ": " + ov.text, ev.key);
        else special.push({ text: cap(name) + ": " + ov.text, key: ev.key });
      }
      if (ov.action === "custom") continue;
    }
    if (ev.group === "unidentified" || ev.group === "no_rule" || ev.group === "continue") continue;
    if (ev.group === "review" && !(d.status === "approved" || d.status === "acknowledged")) continue;
    if (ev.diabetes) diabetes = true;

    const comps = ev.governing ? ev.components.filter((c) => c.ruleId === ev.governing) : ev.components;
    for (const comp of comps) {
      const ins = componentInstruction(name, comp, surgery, d.attrs || {}, d.lastDoseDate || null);
      if (!ins) continue;
      for (const f of ins.staffFlags) if (f) staffFlags.push({ key: ev.key, name, text: f });
      if (ins.section === "insulin") { insulin.push({ text: ins.text, key: ev.key }); continue; }
      if (ins.section === "special") { special.push({ text: ins.text, key: ev.key }); continue; }
      if (comp.rule.category.startsWith("insulin") && comp.resolution.spec.type === "while_npo") {
        insulin.push({ text: "Do not take mealtime (rapid-acting) " + name + " while you are fasting before surgery. Follow your care team's instructions for correction doses.", key: ev.key });
        continue;
      }
      if (SUPPLEMENT.test(comp.rule.category) && comp.resolution.action === "hold") {
        const k = ins.slot.key;
        const last = d.lastDoseDate || (comp.timing && comp.timing.lastDose && comp.timing.lastDose.date) || null;
        if (!supplements.has(k)) supplements.set(k, { slot: ins.slot, names: [], keys: [], last });
        supplements.get(k).names.push(name);
        supplements.get(k).keys.push(ev.key);
        continue;
      }
      addToSlot(ins.slot, ins.text, ev.key);
    }
    for (const lab of ev.labs) {
      const w = labWindow(lab, surgery);
      labs.push({ key: ev.key, text: lab.test + " blood test " + (w.calculable ? w.text.charAt(0).toLowerCase() + w.text.slice(1) : "within " + lab.within_hours_before_surgery + " hours before surgery") +
        ". The result must be " + (lab.operator === "<" ? "below " : lab.operator + " ") + lab.value + " (" + name + ")." });
    }
    if (ev.fasting && !d.override) {
      const f = fastingTimes(ev.fasting, surgery);
      if (!fasting) fasting = { ...f, meds: [name] };
      else fasting.meds.push(name);
    }
  }

  for (const { slot: sl, names, keys, last } of supplements.values()) {
    addToSlot(sl, "Stop all vitamins, herbal products, and dietary supplements, including " + names.join(", ") + "." +
      (last ? " Take your last dose on " + formatDate(last, "long") + "." : ""), keys.join(","));
  }
  if (diabetes) labs.push({ key: "glucose", text: "Your blood sugar will be checked on the day of surgery." });

  const timeline = Array.from(slots.values()).sort((a, b) => b.order - a.order);
  if (fasting) {
    fasting.text = [];
    if (fasting.calculable) {
      fasting.text.push("Clear liquids only starting " + (fasting.strict ? "before " : "at ") + formatInstant(fasting.clearLiquidsStart, surgery.tz) + " (" + (fasting.strict ? "more than " : "") + fasting.clearLiquidsHours + " hours before surgery).");
      fasting.text.push("Nothing at all by mouth starting " + (fasting.strict ? "before " : "at ") + formatInstant(fasting.npoStart, surgery.tz) + " (" + (fasting.strict ? "more than " : "") + fasting.npoHours + " hours before surgery).");
    } else {
      fasting.text.push("Clear liquids only for " + (fasting.strict ? "more than " : "") + fasting.clearLiquidsHours + " hours before your surgery start time.");
      fasting.text.push("Nothing at all by mouth for " + (fasting.strict ? "more than " : "") + fasting.npoHours + " hours before your surgery start time.");
    }
    fasting.text.push("These stricter fasting rules apply because you take " + fasting.meds.join(", ") + ". Tell the surgical team right away if you could not follow them, or if you took a dose later than instructed.");
  }
  return { timeline, insulin, fasting, labs, special, staffFlags };
}
