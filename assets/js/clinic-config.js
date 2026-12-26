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
  surgeonName: "Michael A. Gorin, M.D.",
  // TODO(office-details): fill in the office address and phone numbers.
  officeAddress: "",     // e.g. "123 Main Street, Suite 100, Town, NY 11000"
  clinicPhone: "",       // e.g. "(555) 123-4567"
  afterHoursPhone: "",   // after-hours / on-call line; falls back to clinicPhone

  // Where patients report. Staff choose one of these; there is no free text.
  // `address` prints under the name when set.
  facilities: [
    { id: "msn", name: "Mount Sinai South Nassau", address: "" },
    { id: "peakpoint", name: "Peakpoint Central Nassau Surgery Center", address: "" }
  ],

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

  // IANA time zone used for medication dates and times, e.g.
  // "America/New_York". Leave "" to use this computer's time zone. Staff can
  // change it per patient.
  timeZone: "America/New_York"
};
