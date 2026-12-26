/*
 * Clinic defaults for the pre-op packet builder.
 *
 * These prefill the builder form. Staff can change any of them for a given
 * packet, and the builder can remember clinic details on each computer.
 * Leave a value as "" to start the field empty. Empty fields print as a
 * blank line for the patient to fill in.
 *
 * Never put patient information here.
 */
window.PREOP_CLINIC = {
  clinicName: "",        // e.g. "Downtown Urology"
  clinicPhone: "",       // e.g. "(555) 123-4567"
  afterHoursPhone: "",   // after-hours / on-call line; falls back to clinicPhone
  surgeonName: "",       // e.g. "Dr. Jane Smith"
  location: "",          // e.g. "Main Hospital, 2nd floor surgery check-in"

  fasting: {
    // Current ASA guidance for healthy adults having elective procedures.
    // A clinic may make these longer (stricter). Values shorter than the ASA
    // minimums below are ignored, both here and in the builder form.
    clearLiquidsHours: 2,
    lightMealHours: 6,
    heavyMealHours: 8,

    // Fasting clock times are counted back from the patient's arrival time,
    // which is earlier than the actual start of anesthesia, so this errs on
    // the side of a longer fast.
    // TODO(physician-review): confirm counting back from arrival time (vs.
    // scheduled procedure time) matches local anesthesia department policy.
    countFrom: "arrival"
  },

  // Temperature at which patients should call. Shown in "When to call".
  // TODO(physician-review): confirm fever threshold (101°F / 38.3°C is used
  // here; some practices use 100.4°F / 38°C).
  feverF: 101,
  feverC: 38.3,

  // Default plan for GLP-1 medicines in the medication list:
  //   "continue"  keep taking (2024 multisociety guidance for most patients)
  //   "hold"      weekly dose skipped in the 7 days before, daily dose
  //               skipped on the day of surgery
  // TODO(physician-review): match the local anesthesia department's policy.
  glp1Policy: "continue"
};
