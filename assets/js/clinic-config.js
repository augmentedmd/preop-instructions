/*
 * Clinic settings.
 *
 * Edit the values below to set defaults for your clinic. Leave a value as ""
 * to show a friendly fallback on screen and a blank fill-in line when printed.
 *
 * Any value here can also be set per patient with URL query parameters
 * (see README.md, "Personalized links"). URL values win over these defaults.
 *
 * Do not put patient names or other identifiers here or in links.
 */
window.PREOP_CLINIC = {
  clinicName: "",        // e.g. "Downtown Urology"
  clinicPhone: "",       // e.g. "(555) 123-4567"
  afterHoursPhone: "",   // after-hours / on-call line; falls back to clinicPhone
  surgeonName: "",       // e.g. "Dr. Jane Smith"
  location: "",          // e.g. "Main Hospital, 2nd floor surgery check-in"
  surgeryDate: "",       // free text, e.g. "Tuesday, March 3"
  arrivalTime: "",       // e.g. "6:30 AM" (used to work out fasting clock times)

  fasting: {
    // Current ASA guidance for healthy adults having elective procedures.
    // A clinic may make these longer (stricter). Values shorter than the ASA
    // minimums below are ignored, both here and in URL parameters.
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
  feverC: 38.3
};
