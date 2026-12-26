/*
 * Patient packet content for the pre-op packet builder.
 *
 * Staff use the builder to print this content for the patient, so every
 * string here is written to the patient.
 *
 * How to edit (see README.md for more):
 *   - Text is plain text. Do not put HTML in strings.
 *   - These tokens are filled in from the builder form (or clinic-config.js):
 *       {clinicName} {clinicPhone} {afterHoursPhone} {surgeonName}
 *       {officeAddress} {arrivalTime} {clearHours} {lightHours} {heavyHours}
 *     {blank} prints a fill-in line.
 *   - `shared` holds sections used by every procedure. Each procedure adds to
 *     them (see the field notes on the first procedure).
 *   - Only procedures done under sedation or anesthesia belong here.
 *   - Post-operative instructions are not part of this packet. Patients get
 *     them at discharge (or, for prostatectomy, in a separate document staff
 *     attach), so procedures have no after-surgery content.
 *   - Search for "TODO(physician-review)" to find items that need a
 *     physician to confirm before this is used with patients.
 *
 * Reading level goal: 6th to 8th grade. Short sentences. Common words.
 * Explain medical words the first time they appear.
 */
window.PREOP_DATA = {
  lastReviewed: "", // TODO(physician-review): set after physician review, e.g. "2027-01-15"

  categories: [
    { id: "bladder", name: "Bladder" },
    { id: "prostate", name: "Prostate" },
    { id: "kidney", name: "Kidney and kidney stones" }
  ],

  shared: {
    // "What to expect > In the weeks before"
    before: [
      "Your medicine plan is in the Medicines section of this packet. If anything is unclear, call {clinicPhone}.",
      "If you smoke or vape, try to stop now. Even a few days without smoking helps your body heal.",
      "Plan for an adult to drive you home and stay with you for the first 24 hours.",
      // TODO(physician-review): confirm the pre-op phone call workflow (timing, who calls).
      "Someone from the surgery team may call you 1 business day before surgery to confirm your arrival time. If you have not heard by the afternoon before, call {clinicPhone}."
    ],

    // "What to expect > On the day of your procedure"
    day: [
      "Plan to be there for several hours. Most of this time is check-in and recovery.",
      "A nurse will check you in and ask about your health, medicines, and allergies.",
      "An IV (a small tube in a vein) will be placed in your hand or arm to give fluids and medicine.",
      "You will meet the anesthesia team, who give the medicine that keeps you comfortable. Your surgeon will go over the plan and answer your questions."
    ],

    fasting: {
      intro: "Your stomach must be empty before anesthesia. If food or liquid is in your stomach, it could come up into your lungs while you are asleep. If you do not follow these rules, your surgery may be delayed or canceled for your safety.",
      // TODO(physician-review): fasting rules follow the ASA practice guidelines
      // for preoperative fasting (2017, with the 2023 update on
      // carbohydrate-containing clear liquids) for healthy adults. Confirm local
      // anesthesia policy. Hours can be made stricter per clinic in
      // clinic-config.js or with the ?clear= and ?food= link parameters.
      rules: [
        {
          what: "Heavy meals",
          examples: "Fried or fatty food, or meat",
          hours: "heavy"
        },
        {
          what: "Light meals and milk",
          examples: "Toast, cereal, crackers. Milk, and coffee or tea with milk, cream, or creamer, count as food.",
          hours: "light"
        },
        {
          what: "Clear liquids",
          examples: "Water, apple or white grape juice with no pulp, clear sports drinks, clear soda, black coffee or plain tea with nothing added, and clear carbohydrate drinks if your team gave you one",
          hours: "clear"
        }
      ],
      after: "After that, nothing by mouth. You may take the pills your team told you to take with a small sip of water.",
      notes: [
        "\"Clear\" means you can see through it. Orange juice, milk, smoothies, and protein shakes are not clear liquids.",
        "Do not drink alcohol for 24 hours before surgery.",
        // TODO(physician-review): gum, mints, and hard candy policy varies by anesthesia department.
        "Ask your team if gum, mints, or hard candy are OK on the day of surgery."
      ]
    },

    // Medicine instructions come from the rules library (rules/) and the
    // clinician-reviewed plan. Only general text lives here; it must not
    // state hold intervals or doses.
    meds: {
      intro: "Some medicines must be stopped or changed before surgery. Your care team checked your medicine list and made the plan below. Follow it unless your surgeon or the doctor who prescribes a medicine tells you otherwise.",
      points: [
        "Do not make other changes to your medicines on your own.",
        "For medicines not listed in this plan, follow your usual schedule unless your care team tells you otherwise. Take any morning pills with a small sip of water.",
        "Tell your care team if you start, stop, or change any medicine, vitamin, or supplement before surgery."
      ],
      noList: "Your care team will go over your medicines with you. Write the plan in the table below and bring this packet on the day of surgery.",
      diabetes: [
        "Check your blood sugar when you wake up on the day of surgery. Bring your meter with you.",
        // TODO(physician-review): confirm hypoglycemia instructions while fasting
        // (4 oz clear juice even inside the clear-liquid cutoff, then call).
        "If your sugar is low (under 70) or you feel shaky or sweaty, drink 4 ounces (half a cup) of clear apple juice, even if you are fasting. Check again in 15 minutes and call {clinicPhone}. Tell the team when you arrive."
      ]
    },

    bring: [
      "Photo ID and insurance card",
      "A list of all your medicines (with doses) and allergies. Include vitamins and over-the-counter medicines.",
      "Your inhalers, and your CPAP or BiPAP machine if you use one for sleep apnea",
      "Glasses, hearing aids, or dentures, with a case to keep them in",
      "Loose, comfortable clothes that are easy to put on",
      "Your phone and charger",
      "Any forms your team asked you to bring, like a health care proxy",
      "An adult to drive you home"
    ],

    dayOf: [
      "I followed the eating and drinking rules.",
      "I took only the medicines my team told me to take, with a small sip of water.",
      // TODO(physician-review): confirm whether a chlorhexidine (CHG) wash is used for any of these procedures.
      "I showered or bathed. (If I was given special soap, I used it.)",
      "I did not shave the area where surgery will be done.",
      "I did not put on lotion, powder, perfume, or makeup.",
      "I took off all jewelry, including piercings, and left valuables at home.",
      "I am wearing glasses, not contact lenses.",
      "I did not smoke, vape, or use marijuana today.",
      "I know my arrival time: {arrivalTime}",
      "An adult will drive me home. (I cannot drive, or take a taxi, rideshare, or bus alone.)"
    ],


    callBefore: [
      "You get a fever, cold, flu, cough, or COVID",
      "You have burning when you pee or think you have a bladder infection",
      "You have a new rash, cut, or skin infection near where surgery will be done",
      "Your health or medicines have changed",
      "You need to cancel or change your surgery"
    ],

    // Shown when the procedure or report time is marked TBD.
    timeTbd: "To be determined. Our office will call you with your time.",

    // Clearances and tests staff can select. `label` is shown in the builder;
    // `text` prints in the packet.
    clearances: [
      { id: "medical", label: "Medical clearance (primary care)", text: "Medical clearance from your primary care doctor" },
      { id: "cardiac", label: "Cardiology clearance", text: "Clearance from your cardiologist (heart doctor)" },
      { id: "pulmonary", label: "Pulmonary clearance", text: "Clearance from your pulmonologist (lung doctor)" }
    ],
    tests: [
      { id: "cbc", label: "CBC", text: "Complete blood count (CBC), a blood test" },
      { id: "bmp", label: "Basic metabolic panel (BMP)", text: "Basic metabolic panel (BMP), a blood test" },
      { id: "coags", label: "PT/INR and PTT", text: "Blood clotting tests (PT/INR and PTT)" },
      { id: "typescreen", label: "Type and screen", text: "Type and screen (a blood test for your blood type)" },
      { id: "ua", label: "Urinalysis", text: "Urinalysis (a urine test)" },
      { id: "ucx", label: "Urine culture", text: "Urine culture (a urine test for infection)" },
      { id: "ekg", label: "EKG", text: "EKG (electrocardiogram, a heart test)" },
      { id: "cxr", label: "Chest X-ray", text: "Chest X-ray" }
    ],
    clearanceText: {
      intro: "You need the following before your surgery. Please schedule them as soon as possible.",
      due: "They must be done by {due}.",
      results: [
        "Ask each doctor and lab to send the results to our office. Call {clinicPhone} if you need a lab order or have questions.",
        "Your surgery may need to be moved if these are not done in time."
      ]
    },

    // TODO(physician-review): confirm the pre-op pelvic floor (Kegel) exercise instructions.
    kegel: {
      intro: "Your surgeon recommends pelvic floor (Kegel) exercises before surgery. Strong pelvic floor muscles can help you regain bladder control sooner after surgery. Start now and do them every day until your surgery.",
      steps: [
        "Find the right muscles. They are the muscles you use to stop the flow of urine or to hold in gas. You can try stopping your urine midstream once to learn the feeling, but do not do the exercises while you pee.",
        "Squeeze these muscles and hold for 3 seconds, then relax for 3 seconds. Over the next few weeks, work up to holding for 10 seconds and relaxing for 10 seconds.",
        "Do 10 squeezes in a row. That is 1 set. Do 3 sets every day: 1 lying down, 1 sitting, and 1 standing.",
        "Breathe normally. Do not tighten your belly, thighs, or buttocks, and do not hold your breath.",
        "Your care team will tell you when to start the exercises again after surgery."
      ]
    },

    // Catheter and stent removal. {detail} is the place and time chosen in
    // the builder ("at our office, 7 days after surgery"); {when} is ", " plus
    // the time, or empty.
    tubes: {
      catheter: "You are expected to go home with a urinary catheter (a soft tube that drains urine from your bladder into a bag).",
      stent: "You are expected to have a ureteral stent after surgery. A stent is a thin, soft tube that runs from your kidney to your bladder to help urine drain. You cannot see it. It is temporary and must be removed.",
      stentWarning: "Do not miss your stent removal. A stent left in too long can cause infection, blockage, or kidney damage.",
      removal: "It will be removed {detail}.",
      removalDate: "Our office will tell you the date.",
      removalHome: "You will remove it at home by gently pulling the string{when}. Your care team will show you how.",
      removalUnknown: "Our office will tell you where and when it will be removed."
    },
    removalPlaces: [
      { id: "office", label: "Our office", text: "at our office" },
      { id: "home", label: "At home (stent on a string)", text: "", stentOnly: true },
      { id: "other", label: "Other (type below)", text: "" }
    ],

    // New prescriptions for after surgery. `directions` is the default text
    // staff can edit; `purpose` prints after the name.
    // TODO(physician-review): confirm the purposes and default directions.
    // TODO(antibiotics): add the practice's antibiotic choices and directions.
    postopMeds: [
      { id: "antibiotic", label: "Antibiotic", name: "", namePlaceholder: "Antibiotic name and strength", purpose: "an antibiotic to prevent infection", directions: "" },
      { id: "pyridium", label: "Phenazopyridine (Pyridium) 100 mg", name: "Phenazopyridine (Pyridium) 100 mg", purpose: "for burning or discomfort when you pee. It turns your urine orange. This is harmless", directions: "" },
      { id: "flomax", label: "Tamsulosin (Flomax) 0.4 mg daily", name: "Tamsulosin (Flomax) 0.4 mg", purpose: "to ease stent discomfort", directions: "Take 1 capsule every day until your stent is removed." },
      { id: "pain", label: "Pain medication", name: "", namePlaceholder: "Pain medication name and strength", purpose: "for pain", directions: "" },
      { id: "pain2", label: "Second pain medication", name: "", namePlaceholder: "Pain medication name and strength", purpose: "for pain", directions: "" }
    ],
    painOptions: ["Acetaminophen (Tylenol)", "Ibuprofen (Advil, Motrin)", "Oxycodone", "Oxycodone and acetaminophen (Percocet)", "Tramadol"],
    postopMedText: {
      intro: "Our office will send prescriptions for these new medicines to your pharmacy. Pick them up before your surgery so you have them when you get home.",
      pharmacy: "Your pharmacy:",
      defaultDirections: "Take as directed on the prescription label."
    },

    // Post-operative instructions are not printed in this packet.
    discharge: "Detailed instructions for after your procedure will be given to you when you are discharged.",
    dischargeAttached: "Your instructions for after this surgery are in the separate document attached to this packet. Please read them before your surgery and keep them with this packet."
  },

  procedures: [
    // ------------------------------------------------------------------
    {
      // Field notes:
      //   slug: stable id (used by the builder; keep it unique)
      //   category: one of the `categories` ids above (groups the dropdown)
      //   name / aka / summary: shown at the top of the packet
      //   facts: the four "at a glance" boxes
      //   before, day: added to the shared "What to expect" lists
      //   bowelPrep: null, or { intro, steps } (staff can leave it out)
      //   bring, dayOf: added to the shared lists
      //   postopAttachment: true when staff attach a separate post-op document
      slug: "cystoscopy-or",
      category: "bladder",
      name: "Cystoscopy in the operating room",
      aka: "May include: bladder biopsy, retrograde pyelogram (kidney X-ray), or placing or removing a stent",
      summary: "Your doctor uses a camera to look inside your bladder and urethra while you are asleep or sedated. Other steps may be done at the same time, like taking a small tissue sample (biopsy), taking X-ray pictures of the kidneys, or placing or removing a stent.",
      facts: {
        where: "Hospital or surgery center",
        anesthesia: "General anesthesia (asleep) or sedation",
        time: "About 15 to 45 minutes",
        home: "Usually the same day"
      },
      before: [
        "You may need a urine test before surgery to check for infection. If you are given antibiotics, take every dose."
      ],
      day: [
        "No cuts are made on your skin. The camera goes in through the urethra.",
        "After the procedure, you will rest in the recovery area until you are awake and can drink.",
        "You may need to pee before you go home.",
      ],
      bowelPrep: null,
      bring: [],
      dayOf: []
    },

    // ------------------------------------------------------------------
    {
      slug: "turbt",
      category: "bladder",
      name: "TURBT (bladder tumor removal)",
      aka: "Also called: transurethral resection of bladder tumor",
      summary: "Your surgeon removes a growth (tumor) from the inside of your bladder. A special camera is passed through the urethra, so no cuts are made on your skin. The tissue is sent to a lab to be checked.",
      facts: {
        where: "Hospital or surgery center",
        anesthesia: "General anesthesia (asleep) or spinal",
        time: "About 30 to 90 minutes",
        // TODO(physician-review): confirm typical length of stay.
        home: "Same day or after 1 night"
      },
      before: [
        "You may need a urine test before surgery to check for infection. If you are given antibiotics, take every dose."
      ],
      day: [
        // TODO(physician-review): confirm single post-op intravesical instillation (e.g., gemcitabine or mitomycin) wording and dwell time (~1 hour).
        "Your surgeon may put a medicine into your bladder right after surgery to lower the chance that the tumor comes back. It stays in for about 1 hour, then it is drained.",
        "Your team will tell you when and how you will get your lab results, usually at a follow-up visit."
      ],
      bowelPrep: null,
      bring: [],
      dayOf: []
    },

    // ------------------------------------------------------------------
    {
      slug: "turp-holep",
      category: "prostate",
      name: "TURP or HoLEP (prostate surgery to help you pee)",
      aka: "Also called: transurethral resection of the prostate, holmium laser enucleation of the prostate",
      summary: "Your surgeon removes the part of the prostate that blocks the flow of urine. This is done through the urethra with a camera, so no cuts are made on your skin. TURP uses an electric wire loop. HoLEP uses a laser.",
      facts: {
        where: "Hospital or surgery center",
        anesthesia: "General anesthesia (asleep) or spinal",
        time: "About 1 to 2 hours",
        // TODO(physician-review): confirm typical length of stay.
        home: "Same day or after 1 night"
      },
      before: [
        "You may need a urine test before surgery to check for infection. If you are given antibiotics, take every dose."
      ],
      day: [
        "Your bladder may be rinsed with fluid for a while after surgery. This helps keep blood clots from forming.",
        "The tissue that is removed is sent to a lab to be checked."
      ],
      bowelPrep: null,
      bring: [],
      dayOf: []
    },

    // ------------------------------------------------------------------
    {
      slug: "prostate-biopsy",
      category: "prostate",
      name: "Prostate biopsy",
      aka: "Also called: transrectal biopsy, transperineal biopsy, MRI fusion biopsy",
      summary: "Your doctor takes small samples of the prostate with a thin needle, using ultrasound (and sometimes an MRI) as a guide. The samples are checked for cancer. This biopsy is done while you are sedated or asleep. The needle goes in either through the skin between the scrotum and anus (transperineal) or through the wall of the rectum (transrectal).",
      // Sedation/anesthesia biopsies only; the site excludes local-only procedures.
      facts: {
        where: "Surgery center or hospital",
        anesthesia: "Sedation or general anesthesia (asleep)",
        time: "About 15 to 30 minutes",
        home: "Same day"
      },
      before: [
        "You may need a urine test before the biopsy to check for infection.",
        // TODO(physician-review): confirm risk-factor screening for resistant organisms (prior post-biopsy infection, recent antibiotics, international travel, healthcare exposure) and timeframe.
        "Tell us if you had an infection after a past biopsy, or if you took antibiotics, stayed in a hospital, or traveled outside the country in the past 6 months."
      ],
      day: [
        "You will be sedated or asleep, so you should not feel the biopsy.",
        "An ultrasound probe is placed in the rectum to guide the needle.",
        // TODO(physician-review): confirm typical number of cores.
        "About 12 or more small samples are usually taken.",
        // TODO(physician-review): confirm antibiotic prophylaxis wording; transperineal approaches may use no or reduced prophylaxis.
        "You may be given an antibiotic before the biopsy. Take it exactly as directed.",
        "Your team will tell you how and when you will get your results."
      ],
      bowelPrep: {
        // TODO(physician-review): confirm enema use (typically transrectal only), timing, and type. Sodium phosphate enemas may be avoided in patients with kidney disease.
        intro: "Some people are asked to clean out the rectum before the biopsy. This is usually for a transrectal biopsy. Follow your team's instructions.",
        steps: [
          "If your team tells you to, use one over-the-counter enema (such as a saline or Fleet enema) on the morning of your biopsy, before you leave home.",
          "If you have kidney disease, ask your team which kind of enema to use.",
          "If your team does not ask you to use an enema, you do not need one."
        ]
      },
      bring: [],
      dayOf: []
    },

    // ------------------------------------------------------------------
    {
      slug: "robotic-prostatectomy",
      category: "prostate",
      name: "Robotic prostatectomy (prostate removal)",
      aka: "Also called: robotic-assisted radical prostatectomy, RALP",
      summary: "Your surgeon removes the prostate and the seminal vesicles to treat prostate cancer. It is done through several small cuts in your belly, using a robotic system that your surgeon controls. Nearby lymph nodes may also be removed.",
      facts: {
        where: "Hospital",
        anesthesia: "General anesthesia (asleep)",
        time: "About 2 to 4 hours",
        // TODO(physician-review): confirm typical length of stay (some programs discharge same day).
        home: "Usually after 1 night"
      },
      before: [
        "Plan for help at home for the first week after surgery."
      ],
      day: [
        // TODO(physician-review): confirm drain usage.
        "You may have a small drain (tube) near one of the cuts. It is usually removed before you go home.",
        "Your shoulders may hurt from the gas used to fill your belly during surgery. This goes away in a few days.",
        "You will be asked to get up and walk the evening of surgery."
      ],
      bowelPrep: {
        // TODO(physician-review): bowel prep before robotic prostatectomy varies by surgeon (none vs. clear-liquid diet the day before vs. enema). Confirm.
        intro: "Some surgeons ask for a bowel prep before this surgery, and some do not. Follow your surgeon's instructions.",
        steps: [
          "The day before surgery, you may be asked to eat a light diet or drink only clear liquids.",
          "You may be asked to use one over-the-counter enema (such as Fleet) the night before or the morning of surgery.",
          "If your surgeon does not order a bowel prep, you do not need to do anything."
        ]
      },
      bring: ["Loose pants or shorts with an elastic waist"],
      postopAttachment: true,
      dayOf: []
    },

    // ------------------------------------------------------------------
    {
      slug: "ureteroscopy",
      category: "kidney",
      name: "Ureteroscopy with stent (kidney stone surgery)",
      aka: "Also called: URS, laser lithotripsy, ureteral stent",
      summary: "Your surgeon passes a thin camera through the urethra and bladder, up into the ureter (the tube that drains the kidney) or the kidney. Stones are broken up with a laser and removed. No cuts are made on your skin. A temporary tube called a stent is often left in to help urine drain while you heal.",
      facts: {
        where: "Hospital or surgery center",
        anesthesia: "General anesthesia (asleep)",
        time: "About 30 to 90 minutes",
        home: "Usually the same day"
      },
      before: [
        "You may need a urine test before surgery to check for infection. If you are given antibiotics, take every dose."
      ],
      day: [
        "Stone pieces may be sent to a lab to find out what they are made of. This helps prevent future stones.",
        "Sometimes the ureter is too narrow to reach the stone. If so, a stent is placed to let it widen, and the stone is treated in a second surgery a few weeks later."
      ],
      bowelPrep: null,
      bring: [],
      dayOf: []
    },

    // ------------------------------------------------------------------
    {
      slug: "pcnl",
      category: "kidney",
      name: "PCNL (kidney stone surgery through the back)",
      aka: "Also called: percutaneous nephrolithotomy, \"perc\"",
      summary: "Your surgeon removes large kidney stones through a small cut in your back or side. A tube is placed into the kidney, and a camera is used to break up and remove the stones.",
      facts: {
        where: "Hospital",
        anesthesia: "General anesthesia (asleep)",
        time: "About 1 to 3 hours",
        // TODO(physician-review): confirm typical length of stay.
        home: "Often after 1 night"
      },
      before: [
        "You may need a CT scan before surgery if you have not had a recent one.",
        // TODO(physician-review): confirm pre-op antibiotic course for PCNL (some guidelines suggest ~1 week for selected patients).
        "You will need a urine test to check for infection. Some people take antibiotics for about a week before surgery. If you are given antibiotics, take every dose."
      ],
      day: [
        "You will lie on your stomach or your back during surgery.",
        // TODO(physician-review): confirm typical tube/stent/catheter management and duration after PCNL.
        "You may wake up with one or more tubes: a tube from your back that drains urine into a bag (nephrostomy tube), a stent, or a catheter in your bladder. These are often removed in 1 to 2 days, but some people go home with one.",
        "You may have an X-ray or CT scan after surgery to check for any stone pieces left behind."
      ],
      bowelPrep: null,
      bring: [],
      dayOf: []
    },

    // ------------------------------------------------------------------
    {
      slug: "nephrectomy",
      category: "kidney",
      name: "Robotic or laparoscopic kidney surgery (nephrectomy or partial nephrectomy)",
      aka: "Also called: radical nephrectomy, partial nephrectomy, kidney removal",
      summary: "Your surgeon removes the whole kidney (nephrectomy) or only the part with a tumor (partial nephrectomy). This is done through several small cuts in your belly or side, often using a robotic system that your surgeon controls.",
      facts: {
        where: "Hospital",
        anesthesia: "General anesthesia (asleep)",
        time: "About 2 to 4 hours",
        // TODO(physician-review): confirm typical length of stay.
        home: "Usually after 1 to 2 nights"
      },
      before: [
        "Tell your team if you have only one kidney or have kidney disease."
      ],
      day: [
        "You may wake up with a catheter (a soft tube in your bladder to drain urine), and sometimes a drain near one of the cuts. These are usually removed before you go home.",
        "Your shoulders may hurt from the gas used to fill your belly during surgery. This goes away in a few days.",
        "You will be asked to get up and walk the day of or the day after surgery."
      ],
      // TODO(physician-review): bowel prep intentionally omitted (not routinely used). Add one here if your practice uses it.
      bowelPrep: null,
      bring: [],
      dayOf: []
    }
  ]
};
