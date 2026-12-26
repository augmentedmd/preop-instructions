// Surgery date and time calculations, in the patient's time zone.
//
// Timing conventions are kept separate and never converted into each other:
//   days         calendar days; whether the surgery day counts comes from the
//                rule (includes_procedure_day) or the library's
//                timing_conventions. If neither defines it, no exact date is
//                calculated and the result is flagged.
//   daily_doses  number of scheduled once-daily doses to omit before surgery.
//   hours        elapsed hours before the scheduled surgery start time.
//   months       calendar months (relative instruction only).
// A strict ">" comparator adds one whole unit: "> 8 days including the day
// of surgery" means at least 9 drug-free days counting the surgery day.

const DAY_MS = 86400000;

function parts(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
}

export function addDays(iso, n) {
  const p = parts(iso);
  const t = new Date(Date.UTC(p.y, p.m - 1, p.d) + n * DAY_MS);
  return t.toISOString().slice(0, 10);
}

export function addMonths(iso, n) {
  const p = parts(iso);
  const first = new Date(Date.UTC(p.y, p.m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(p.d, last))).toISOString().slice(0, 10);
}

export function daysBetween(fromIso, toIso) {
  const a = parts(fromIso), b = parts(toIso);
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / DAY_MS);
}

function tzParts(ms, tz) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const o = {};
  for (const p of f.formatToParts(new Date(ms))) o[p.type] = p.value;
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second };
}

function offsetAt(ms, tz) {
  const p = tzParts(ms, tz);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
}

// Wall-clock date and time in a time zone -> epoch milliseconds.
export function zonedToInstant(iso, hhmm, tz) {
  const p = parts(iso);
  const [h, mi] = String(hhmm).split(":").map(Number);
  const guess = Date.UTC(p.y, p.m - 1, p.d, h, mi);
  let ms = guess - offsetAt(guess, tz);
  const second = guess - offsetAt(ms, tz);
  if (second !== ms) ms = second;
  return ms;
}

export function instantToZoned(ms, tz) {
  const p = tzParts(ms, tz);
  const pad = (n) => String(n).padStart(2, "0");
  return { date: p.y + "-" + pad(p.m) + "-" + pad(p.d), time: pad(p.h) + ":" + pad(p.mi) };
}

export function formatDate(iso, style = "short") {
  const p = parts(iso);
  if (!p) return "";
  const d = new Date(Date.UTC(p.y, p.m - 1, p.d, 12));
  return d.toLocaleDateString("en-US", style === "long"
    ? { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" }
    : { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
}

export function formatTime(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  if (h === 0 && m === 0) return "12:00 midnight";
  if (h === 12 && m === 0) return "12:00 noon";
  return (h % 12 || 12) + ":" + String(m).padStart(2, "0") + " " + (h < 12 ? "AM" : "PM");
}

export function formatInstant(ms, tz) {
  const z = instantToZoned(ms, tz);
  return formatDate(z.date) + ", " + formatTime(z.time);
}

export function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }

// surgery: { date: "YYYY-MM-DD" | null, time: "HH:MM" | null, tz }
// spec: timing spec from rules-engine.js. conventions: library.timing_conventions.
export function computeTiming(spec, surgery, conventions = {}) {
  const D = surgery && surgery.date;
  const T = D && surgery.time ? zonedToInstant(D, surgery.time, surgery.tz) : null;
  const out = { type: spec.type, calculable: false, ambiguity: null, sortDays: 0, relative: "", lastDose: null, firstWithheld: null, dosesToOmit: null };

  switch (spec.type) {
    case "days": {
      const n = spec.n;
      if (spec.unit === "daily_doses") {
        out.relative = "Skip the " + plural(n, "daily dose") + " before surgery";
        out.dosesToOmit = n;
        out.sortDays = n;
        if (D) {
          out.firstWithheld = addDays(D, -n);
          out.lastDose = { date: addDays(D, -(n + 1)), text: formatDate(addDays(D, -(n + 1))) };
          out.calculable = true;
        }
        break;
      }
      const strict = spec.comparator === ">";
      const includes = spec.includesProcedureDay != null ? spec.includesProcedureDay
        : conventions && conventions.hold_days_includes_procedure_day != null ? conventions.hold_days_includes_procedure_day : null;
      const minDays = n + (strict ? 1 : 0);
      out.relative = (strict ? "More than " : spec.comparator === ">=" ? "At least " : "") + plural(n, "day") + " before surgery" +
        (spec.includesProcedureDay ? ", counting the day of surgery" : "");
      out.sortDays = includes === false ? minDays : includes === true ? minDays - 1 : n;
      if (includes == null) {
        out.ambiguity = "The rule does not say whether the day of surgery counts toward the " + plural(n, "day") + " hold, so an exact last-dose date is not calculated. Set timing_conventions in the rules library after clinical approval.";
        break;
      }
      // Drug-free calendar days needed, counting the surgery day when includes is true.
      const freeBefore = includes ? minDays - 1 : minDays;
      out.dosesToOmit = null;
      if (D) {
        out.firstWithheld = addDays(D, -freeBefore);
        out.lastDose = { date: addDays(D, -(freeBefore + 1)), text: formatDate(addDays(D, -(freeBefore + 1))), onOrBefore: strict || spec.comparator === ">=" };
        out.calculable = true;
      }
      break;
    }
    case "hours": {
      const n = spec.n;
      out.relative = (spec.comparator === ">" ? "More than " : "") + plural(n, "hour") + " before surgery";
      out.sortDays = n / 24;
      if (T != null) {
        const cut = T - n * 3600000;
        const z = instantToZoned(cut, surgery.tz);
        out.lastDose = { instant: cut, date: z.date, text: (spec.comparator === ">" ? "Before " : "No later than ") + formatInstant(cut, surgery.tz), strictBefore: spec.comparator === ">" };
        out.firstWithheld = z.date;
        out.calculable = true;
      } else if (D) {
        out.ambiguity = "Add the surgery start time to calculate the last dose.";
      }
      break;
    }
    case "months": {
      out.relative = plural(spec.n, "month") + " before surgery";
      out.sortDays = spec.n * 30;
      if (D) out.anchorDate = addMonths(D, -spec.n);
      out.ambiguity = "Month-based hold: confirm the exact last dose with the prescriber.";
      break;
    }
    case "morning_of_surgery":
      out.relative = "Morning of surgery";
      out.sortDays = 0;
      if (D) { out.lastDose = { date: addDays(D, -1), text: "The day before surgery (" + formatDate(addDays(D, -1)) + ")" }; out.firstWithheld = D; out.calculable = true; }
      break;
    case "day_of_surgery":
      out.relative = "Day of surgery";
      out.sortDays = 0;
      if (D) { out.firstWithheld = D; out.calculable = true; }
      break;
    case "while_npo":
      out.relative = "While fasting before surgery";
      out.sortDays = 0.1;
      out.calculable = !!D;
      break;
    case "day_before_morning":
      out.relative = "Morning of the day before surgery";
      out.sortDays = 1;
      if (D) { out.lastDose = { date: addDays(D, -1), text: "Morning of " + formatDate(addDays(D, -1)) }; out.firstWithheld = addDays(D, -1); out.calculable = true; }
      break;
    case "day_before_evening":
      out.relative = "Evening of the day before surgery";
      out.sortDays = 0.5;
      if (D) { out.lastDose = { date: addDays(D, -1), text: "Morning dose on " + formatDate(addDays(D, -1)) }; out.firstWithheld = addDays(D, -1); out.calculable = true; }
      break;
    case "dose_change_days": {
      const sub = computeTiming({ type: "days", n: spec.n, comparator: spec.comparator, includesProcedureDay: spec.includesProcedureDay }, surgery, conventions);
      out.relative = plural(spec.n, "day") + " before surgery";
      out.sortDays = spec.n;
      out.ambiguity = sub.ambiguity;
      if (sub.calculable) { out.changeStarts = sub.firstWithheld; out.calculable = true; }
      break;
    }
    case "basal_insulin":
      out.relative = "Evening before or morning of surgery";
      out.sortDays = 0.6;
      if (D) { out.adjustmentDates = [addDays(D, -1), D]; out.calculable = true; }
      break;
    default:
      out.relative = "";
  }
  return out;
}

export function labWindow(test, surgery) {
  const D = surgery && surgery.date;
  if (D && surgery.time) {
    const T = zonedToInstant(D, surgery.time, surgery.tz);
    const start = T - test.within_hours_before_surgery * 3600000;
    return { start, text: "Between " + formatInstant(start, surgery.tz) + " and surgery", calculable: true };
  }
  return { start: null, text: "Within " + test.within_hours_before_surgery + " hours before surgery", calculable: false };
}

export function fastingTimes(fasting, surgery) {
  const D = surgery && surgery.date;
  const strict = fasting.comparator === ">";
  const res = { strict, clearLiquidsHours: fasting.clear_liquids_only_hours, npoHours: fasting.strict_npo_hours, calculable: false };
  if (D && surgery.time) {
    const T = zonedToInstant(D, surgery.time, surgery.tz);
    if (fasting.clear_liquids_only_hours) res.clearLiquidsStart = T - fasting.clear_liquids_only_hours * 3600000;
    if (fasting.strict_npo_hours) res.npoStart = T - fasting.strict_npo_hours * 3600000;
    res.calculable = true;
  }
  return res;
}
