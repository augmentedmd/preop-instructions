import { test } from "node:test";
import assert from "node:assert/strict";
import { computeTiming, zonedToInstant, instantToZoned, addMonths, labWindow, fastingTimes } from "../assets/js/meds/schedule.js";
import { SURGERY } from "./helpers.mjs";

const NONE = { hold_days_includes_procedure_day: null };

test("GLP-1 '> 8 days including the day of surgery' is a D-9 last dose, not a 7-day hold", () => {
  const t = computeTiming({ type: "days", n: 8, comparator: ">", includesProcedureDay: true, unit: "calendar_days" }, SURGERY, NONE);
  assert.equal(t.calculable, true);
  assert.equal(t.lastDose.date, "2027-02-23");
  assert.equal(t.firstWithheld, "2027-02-24");
  assert.equal(t.ambiguity, null);
});

test("liraglutide '> 3 days including the day of surgery' is a D-4 last dose", () => {
  const t = computeTiming({ type: "days", n: 3, comparator: ">", includesProcedureDay: true }, SURGERY, NONE);
  assert.equal(t.lastDose.date, "2027-02-28");
});

test("day-based rules that do not define procedure-day counting are flagged, not guessed", () => {
  const t = computeTiming({ type: "days", n: 2, comparator: null }, SURGERY, NONE);
  assert.equal(t.calculable, false);
  assert.equal(t.lastDose, null);
  assert.match(t.ambiguity, /does not say whether the day of surgery counts/);
  assert.equal(t.relative, "2 days before surgery");
});

test("the library timing convention, once set, is applied", () => {
  const before = computeTiming({ type: "days", n: 3, comparator: ">=" }, SURGERY, { hold_days_includes_procedure_day: false });
  assert.equal(before.firstWithheld, "2027-03-01");
  assert.equal(before.lastDose.date, "2027-02-28");
  const including = computeTiming({ type: "days", n: 3, comparator: ">=" }, SURGERY, { hold_days_includes_procedure_day: true });
  assert.equal(including.lastDose.date, "2027-03-01");
});

test("warfarin: skip 5 daily doses, so the last dose is D-6", () => {
  const t = computeTiming({ type: "days", n: 5, unit: "daily_doses" }, SURGERY, NONE);
  assert.equal(t.dosesToOmit, 5);
  assert.equal(t.lastDose.date, "2027-02-26");
  assert.equal(t.firstWithheld, "2027-02-27");
});

test("hour-based holds are elapsed hours in the patient's time zone, across DST", () => {
  const s = { date: "2027-03-15", time: "07:30", tz: "America/New_York" };
  const t = computeTiming({ type: "hours", n: 48 }, s, NONE);
  assert.equal(zonedToInstant(s.date, s.time, s.tz) - t.lastDose.instant, 48 * 3600000);
  assert.deepEqual(instantToZoned(t.lastDose.instant, s.tz), { date: "2027-03-13", time: "06:30" });
  const la = computeTiming({ type: "hours", n: 24 }, { ...SURGERY, tz: "America/Los_Angeles" }, NONE);
  assert.equal(new Date(la.lastDose.instant).toISOString(), "2027-03-03T15:30:00.000Z");
});

test("hour-based holds without a surgery time are flagged", () => {
  const t = computeTiming({ type: "hours", n: 24 }, { ...SURGERY, time: null }, NONE);
  assert.equal(t.calculable, false);
  assert.match(t.ambiguity, /surgery start time/);
});

test("morning of surgery, day-before regimens, and months", () => {
  assert.equal(computeTiming({ type: "morning_of_surgery" }, SURGERY, NONE).lastDose.date, "2027-03-03");
  assert.equal(computeTiming({ type: "day_before_morning" }, SURGERY, NONE).lastDose.text, "Morning of Wed, Mar 3");
  const m = computeTiming({ type: "months", n: 1 }, SURGERY, NONE);
  assert.equal(m.calculable, false);
  assert.equal(m.anchorDate, "2027-02-04");
  assert.equal(addMonths("2027-03-31", -1), "2027-02-28");
});

test("lab and fasting windows count back from the surgery start time", () => {
  const lab = labWindow({ test: "INR", within_hours_before_surgery: 24 }, SURGERY);
  assert.equal(lab.text, "Between Wed, Mar 3, 7:30 AM and surgery");
  const f = fastingTimes({ clear_liquids_only_hours: 16, strict_npo_hours: 8, comparator: ">" }, SURGERY);
  assert.deepEqual(instantToZoned(f.clearLiquidsStart, SURGERY.tz), { date: "2027-03-03", time: "15:30" });
  assert.deepEqual(instantToZoned(f.npoStart, SURGERY.tz), { date: "2027-03-03", time: "23:30" });
  assert.equal(fastingTimes({ clear_liquids_only_hours: 16, strict_npo_hours: 8 }, { ...SURGERY, time: null }).calculable, false);
});
