/*
 * Procedure content for the pre-op instructions site.
 *
 * How to edit (see README.md for more):
 *   - Text is plain text. Do not put HTML in strings.
 *   - These tokens are filled in from clinic-config.js or the link:
 *       {clinicName} {clinicPhone} {afterHoursPhone} {surgeonName}
 *       {arrivalTime} {fever} {clearHours} {lightHours} {heavyHours}
 *     {blank} prints a fill-in line.
 *   - `shared` holds sections used by every procedure. Each procedure adds to
 *     or replaces them (see the field notes on the first procedure).
 *   - Search for "TODO(physician-review)" to find items that need a
 *     physician to confirm before this is used with patients.
 *
 * Reading level goal: 6th to 8th grade. Short sentences. Common words.
 * Explain medical words the first time they appear.
 */
window.PREOP_DATA = {
  lastReviewed: "", // TODO(physician-review): set after physician review, e.g. "2027-01-15"

  categories: [
    { id: "bladder", name: "Bladder", blurb: "Procedures that look inside or treat the bladder.", icon: "bladder" },
    { id: "prostate", name: "Prostate", blurb: "Procedures for an enlarged prostate or to check for prostate cancer.", icon: "prostate" },
    { id: "kidney", name: "Kidney and kidney stones", blurb: "Procedures to remove kidney stones or treat the kidney.", icon: "kidney" }
  ],

  shared: {
    // Shown under "What to expect > In the weeks before" for procedures with anesthesia.
    beforeAnesthesia: [
      "You may need tests before surgery, like blood tests, a urine test, or an EKG (a heart test). Some people also need a visit with their primary care doctor or heart doctor.",
      "Ask your care team which medicines to stop and when. Write the plan in the medicine table on this page.",
      "If you smoke or vape, try to stop now. Even a few days without smoking helps your body heal.",
      "Plan for an adult to drive you home and stay with you for the first 24 hours.",
      // TODO(physician-review): confirm the pre-op phone call workflow (timing, who calls).
      "Someone from the surgery team may call you 1 business day before surgery to confirm your arrival time. If you have not heard by the afternoon before, call {clinicPhone}."
    ],

    // Shown under "What to expect > On the day" for procedures with anesthesia.
    dayAnesthesia: [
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
        "Ask your team if gum, mints, or hard candy are OK on the day of surgery.",
        "If you take a GLP-1 medicine (like Ozempic, Wegovy, Mounjaro, or Zepbound), your team may ask you to drink only clear liquids for the whole day before surgery. See the Medicines section."
      ]
    },

    meds: {
      bloodThinners: {
        title: "Blood thinners",
        intro: "Blood thinners raise the risk of bleeding during and after surgery. But stopping them can raise the risk of a blood clot, heart attack, or stroke.",
        key: "Do not stop or change a blood thinner on your own. Your surgeon and the doctor who prescribes it will decide together if and when you stop it, and when to start it again.",
        points: [
          "Tell your surgeon right away if you have a heart stent, an artificial (mechanical) heart valve, or have had a blood clot or stroke, especially in the past year.",
          "Write the date of your last dose in the medicine table below."
        ],
        examples: [
          "Warfarin (Coumadin, Jantoven)",
          "Apixaban (Eliquis)",
          "Rivaroxaban (Xarelto)",
          "Dabigatran (Pradaxa)",
          "Edoxaban (Savaysa)",
          "Clopidogrel (Plavix)",
          "Prasugrel (Effient)",
          "Ticagrelor (Brilinta)",
          "Cilostazol (Pletal)",
          "Aspirin, including low-dose (81 mg) aspirin",
          "Blood thinner shots, like enoxaparin (Lovenox)"
        ]
      },

      glp1: {
        // TODO(physician-review): based on the 2024 multisociety guidance on
        // GLP-1 receptor agonists in the perioperative period (ASA, AGA,
        // ASMBS, ISPOR, SAGES): most patients continue; consider a 24-hour
        // clear-liquid diet and/or holding (weekly dose 1 week before, daily
        // dose on the day of surgery) for higher-risk patients (dose
        // escalation phase, higher doses, GI symptoms). Confirm the local
        // anesthesia department's policy and whether it differs.
        title: "GLP-1 medicines (for diabetes or weight loss)",
        intro: "These medicines slow down how fast your stomach empties. Food can stay in your stomach longer, even when you follow the fasting rules.",
        examples: [
          "Semaglutide (Ozempic, Wegovy, Rybelsus)",
          "Tirzepatide (Mounjaro, Zepbound)",
          "Dulaglutide (Trulicity)",
          "Liraglutide (Victoza, Saxenda)",
          "Exenatide (Byetta, Bydureon BCise)"
        ],
        points: [
          "Tell your surgery team that you take one, and your dose. Tell them if you started it or raised the dose in the past few months.",
          "Most people can keep taking it. Do not stop it on your own, especially if you take it for diabetes.",
          "Your team may ask you to drink only clear liquids for the 24 hours before surgery.",
          "Some people are asked to skip a dose: the weekly shot in the week before surgery, or the daily pill or shot on the day of surgery. Your team will tell you if this is right for you.",
          "Call {clinicPhone} before surgery if you have nausea, throwing up, belly pain, bloating, or constipation. Tell the team on the day of surgery too. Your surgery may need to be moved for your safety."
        ]
      },

      diabetes: {
        title: "Diabetes medicines",
        points: [
          "Check your blood sugar when you wake up on the day of surgery. Bring your meter with you.",
          // TODO(physician-review): confirm hypoglycemia instructions while fasting
          // (4 oz clear juice even inside the clear-liquid cutoff, then call).
          "If your sugar is low (under 70) or you feel shaky or sweaty, drink 4 ounces (half a cup) of clear apple juice, even if you are fasting. Check again in 15 minutes and call {clinicPhone}. Tell the team when you arrive.",
          // TODO(physician-review): insulin dose adjustment (commonly ~75-80% of
          // long-acting/basal the evening before, hold prandial while NPO) — confirm
          // local protocol. Pump settings per endocrine/anesthesia.
          "Insulin: your team will tell you how much to take. Many people take a smaller dose of long-acting insulin the night before surgery, and skip mealtime insulin while not eating. If you use an insulin pump, ask what setting to use.",
          // TODO(physician-review): confirm holding metformin and other oral agents (e.g., sulfonylureas) the morning of surgery.
          "Metformin and most other diabetes pills: usually do not take them on the morning of surgery.",
          // TODO(physician-review): per FDA labeling, stop canagliflozin,
          // dapagliflozin, empagliflozin at least 3 days and ertugliflozin at
          // least 4 days before scheduled surgery. Confirm local protocol.
          "SGLT2 pills usually must be stopped 3 days before surgery (4 days for ertugliflozin). This lowers the risk of a serious problem called ketoacidosis. Some people take these for heart failure or kidney disease. The same rule applies."
        ],
        examples: [
          "SGLT2 pills: canagliflozin (Invokana), dapagliflozin (Farxiga), empagliflozin (Jardiance), ertugliflozin (Steglatro), and combination pills that contain them (like Synjardy, Xigduo XR, Glyxambi, and Invokamet)"
        ]
      },

      supplements: {
        title: "Vitamins, herbs, and supplements",
        points: [
          // TODO(physician-review): 7 days used here; some practices use 14 days. Confirm whether a plain multivitamin may be continued.
          "Stop vitamins, herbs, and supplements 7 days before surgery, unless your team tells you otherwise. Some of them raise the risk of bleeding.",
          "Tell your team about any weight-loss pills or diet products you take.",
          "Tell your team if you use marijuana (cannabis) or CBD, in any form."
        ],
        examples: [
          "Fish oil (omega-3), vitamin E, garlic pills, ginkgo, ginseng, turmeric, and St. John's wort"
        ]
      },

      painRelievers: {
        title: "Pain relievers",
        points: [
          // TODO(physician-review): confirm NSAID hold interval (7 days used here) and whether it applies to all procedures listed.
          "Stop NSAID pain relievers 7 days before surgery, unless your surgeon says otherwise. These include ibuprofen (Advil, Motrin), naproxen (Aleve), meloxicam (Mobic), and diclofenac (Voltaren pills).",
          "Acetaminophen (Tylenol) is OK to take.",
          "If a doctor told you to take aspirin for your heart, see Blood thinners above. Do not stop it on your own."
        ]
      },

      everyday: {
        title: "Your other daily medicines",
        points: [
          "Most heart, blood pressure, thyroid, seizure, breathing, and mood medicines are taken on the morning of surgery with a small sip of water. Your team will tell you which ones.",
          // TODO(physician-review): confirm guidance on holding ACE inhibitors/ARBs and diuretics the morning of surgery.
          "Some blood pressure pills and water pills are often skipped on the morning of surgery. Examples: lisinopril, losartan, and furosemide (Lasix). Ask your team.",
          "Use your inhalers as usual on the morning of surgery, and bring them with you."
        ]
      },

      office: {
        title: "Your other medicines",
        points: [
          "Take all your usual medicines, including diabetes medicines, as you normally would, unless your doctor tells you otherwise.",
          "Tell us if you take an antibiotic or have any drug allergies."
        ]
      }
    },

    bringAnesthesia: [
      "Photo ID and insurance card",
      "A list of all your medicines (with doses) and allergies. Include vitamins and over-the-counter medicines.",
      "Your inhalers, and your CPAP or BiPAP machine if you use one for sleep apnea",
      "Glasses, hearing aids, or dentures, with a case to keep them in",
      "Loose, comfortable clothes that are easy to put on",
      "Your phone and charger",
      "Any forms your team asked you to bring, like a health care proxy",
      "An adult to drive you home"
    ],

    bringOffice: [
      "Photo ID and insurance card",
      "A list of all your medicines (with doses) and allergies",
      "Glasses or hearing aids if you use them"
    ],

    dayOfAnesthesia: [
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

    dayOfOffice: [
      "I know my appointment time.",
      "I have my medicine list and ID with me."
    ],

    afterAnesthesia: [
      "For 24 hours after anesthesia or sedation, do not drive, drink alcohol, use machines or power tools, or sign important papers.",
      "Start with liquids and light foods. Go back to your normal diet as you feel able.",
      "Get up and walk several times a day. This helps prevent blood clots and lung problems.",
      "Take pain medicine as directed. Opioid pain medicine can cause constipation, so use a stool softener if your team recommends one. Do not drive while taking opioid pain medicine.",
      "You will get discharge instructions before you go home. Those instructions are made just for you. Follow them."
    ],

    callBefore: [
      "You get a fever, cold, flu, cough, or COVID",
      "You have burning when you pee or think you have a bladder infection",
      "You have a new rash, cut, or skin infection near where surgery will be done",
      "Your health or medicines have changed",
      "You need to cancel or change your surgery"
    ],

    callAfterOffice: [
      "A fever of {fever} or higher, or shaking chills",
      "You cannot pee, or only a little comes out",
      "Your urine is dark red or has clots",
      "Pain that does not get better with acetaminophen (Tylenol)"
    ],

    callAfter: [
      "A fever of {fever} or higher, or shaking chills",
      "Pain that does not get better with your pain medicine",
      "Nausea or throwing up that will not stop, or you cannot keep liquids down",
      "Your urine is dark red or has clots, and it does not get lighter after you drink more fluids",
      "Redness, swelling, pus, or bleeding from a cut (incision)",
      "Pain or swelling in one leg"
    ],

    er: [
      "Chest pain or trouble breathing",
      "Fainting, or feeling like you will faint",
      "Fever with confusion, a very fast heartbeat, or feeling very sick (signs of a serious infection)",
      "Bleeding that will not stop",
      "You cannot pee at all, your lower belly feels full or painful, and you cannot reach your care team"
    ]
  },

  procedures: [
    // ------------------------------------------------------------------
    {
      // URL id: procedure.html?p=cystoscopy-office
      slug: "cystoscopy-office",
      category: "bladder",
      name: "Cystoscopy in the office",
      aka: "Also called: flexible cystoscopy, bladder scope",
      summary: "Your doctor uses a thin, bendable camera to look inside your bladder and urethra (the tube you pee through). It is done in the office while you are awake.",
      // "office" uses the office lists (no fasting, no driver needed);
      // "anesthesia" uses the anesthesia lists.
      type: "office",
      tags: ["Office", "Awake"],
      facts: {
        where: "Doctor's office",
        anesthesia: "Numbing gel. You stay awake.",
        // TODO(physician-review): confirm typical durations shown for each procedure.
        time: "About 5 to 10 minutes",
        home: "Right after. You can drive yourself."
      },
      before: [
        // TODO(physician-review): confirm antibiotic/infection screening wording for office cystoscopy.
        "Tell us if you have burning when you pee or think you have a bladder infection. Also tell us if you have an artificial heart valve or a joint replacement."
      ],
      day: [
        // TODO(physician-review): confirm whether patients should arrive able to give a urine sample.
        "You may be asked for a urine sample when you arrive, so try not to pee right before you check in.",
        "You will undress from the waist down and lie on an exam table.",
        "Numbing gel is put into the urethra. This makes the test more comfortable.",
        "The doctor gently passes the camera into your bladder. Your bladder is filled with sterile water so the doctor can see. You may feel pressure and a strong need to pee.",
        "The doctor will usually talk with you about what they saw right after the test."
      ],
      // "none", "standard", or "biopsy"
      fasting: "none",
      meds: {
        // Replaces the shared blood thinner key message (optional).
        // TODO(physician-review): confirm that anticoagulants/antiplatelets are generally continued for office cystoscopy.
        bloodThinnersNote: "Most people keep taking their blood thinners for an office cystoscopy. Ask your team if you are not sure.",
        // Which shared medicine blocks to show.
        show: ["bloodThinners", "office"]
      },
      bowelPrep: null,
      bring: [],
      dayOf: ["I ate, drank, and took my medicines as usual."],
      after: [
        "Mild burning when you pee, and needing to pee often, are normal for 1 to 2 days.",
        "Pink urine or a few drops of blood are normal for 1 to 2 days.",
        "Drink extra water for the rest of the day, unless your doctor has told you to limit fluids.",
        "You can go back to your normal activities right away."
      ],
      callAfter: ["Burning, pain, or blood in the urine that lasts more than 2 days or gets worse"],
      er: []
    },

    // ------------------------------------------------------------------
    {
      slug: "cystoscopy-or",
      category: "bladder",
      name: "Cystoscopy in the operating room",
      aka: "May include: bladder biopsy, retrograde pyelogram (kidney X-ray), or placing or removing a stent",
      summary: "Your doctor uses a camera to look inside your bladder and urethra while you are asleep or sedated. Other steps may be done at the same time, like taking a small tissue sample (biopsy), taking X-ray pictures of the kidneys, or placing or removing a stent.",
      type: "anesthesia",
      tags: ["Surgery center or hospital", "Anesthesia", "Same day"],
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
        "If a stent was placed, you will be told how and when it will be removed."
      ],
      fasting: "standard",
      meds: {
        bloodThinnersNote: "Your surgeon will tell you if you need to stop. This depends on what is being done. For example, a biopsy has more risk of bleeding.",
        show: ["bloodThinners", "glp1", "diabetes", "supplements", "painRelievers", "everyday"]
      },
      bowelPrep: null,
      bring: [],
      dayOf: [],
      after: [
        "Burning when you pee, needing to pee often, and pink urine are common for 1 to 3 days.",
        "If you had a biopsy, you may see blood in your urine for several days.",
        "Drink plenty of fluids, unless told otherwise.",
        "If a stent was placed, see the stent information your team gives you. Stents can cause discomfort and blood in the urine until they are removed."
      ],
      callAfter: ["You cannot pee, or only a little comes out"],
      er: []
    },

    // ------------------------------------------------------------------
    {
      slug: "turbt",
      category: "bladder",
      name: "TURBT (bladder tumor removal)",
      aka: "Also called: transurethral resection of bladder tumor",
      summary: "Your surgeon removes a growth (tumor) from the inside of your bladder. A special camera is passed through the urethra, so no cuts are made on your skin. The tissue is sent to a lab to be checked.",
      type: "anesthesia",
      tags: ["Hospital or surgery center", "Anesthesia"],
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
        // TODO(physician-review): confirm catheter duration wording after TURBT.
        "You may wake up with a catheter (a soft tube in your bladder to drain urine). It may stay in for a few hours or a few days.",
        // TODO(physician-review): confirm single post-op intravesical instillation (e.g., gemcitabine or mitomycin) wording and dwell time (~1 hour).
        "Your surgeon may put a medicine into your bladder right after surgery to lower the chance that the tumor comes back. It stays in for about 1 hour, then it is drained.",
        "Your team will tell you when and how you will get your lab results, usually at a follow-up visit."
      ],
      fasting: "standard",
      meds: {
        bloodThinnersNote: "Blood thinners are usually stopped before this surgery, but only with the OK of your surgeon and the doctor who prescribes them.",
        show: ["bloodThinners", "glp1", "diabetes", "supplements", "painRelievers", "everyday"]
      },
      bowelPrep: null,
      bring: [],
      dayOf: [],
      after: [
        "Blood in your urine is common. It may come and go for up to 2 to 3 weeks. Drink plenty of fluids to keep your urine light pink or clear.",
        "Bleeding can start again about 1 to 2 weeks after surgery as the inside of the bladder heals. If this happens, rest and drink more fluids. Call if it does not clear up or you see clots.",
        "Burning and needing to pee often are common.",
        // TODO(physician-review): confirm lifting limit and duration after TURBT.
        "Do not lift more than 10 pounds or do hard exercise for 2 weeks.",
        "Do not strain when you have a bowel movement. Use a stool softener if needed.",
        "If you go home with a catheter, you will be taught how to care for it."
      ],
      callAfter: [
        "Your catheter stops draining urine",
        "You cannot pee after your catheter is removed"
      ],
      er: []
    },

    // ------------------------------------------------------------------
    {
      slug: "turp-holep",
      category: "prostate",
      name: "TURP or HoLEP (prostate surgery to help you pee)",
      aka: "Also called: transurethral resection of the prostate, holmium laser enucleation of the prostate",
      summary: "Your surgeon removes the part of the prostate that blocks the flow of urine. This is done through the urethra with a camera, so no cuts are made on your skin. TURP uses an electric wire loop. HoLEP uses a laser.",
      type: "anesthesia",
      tags: ["Hospital", "Anesthesia"],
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
        // TODO(physician-review): confirm typical catheter duration after TURP/HoLEP.
        "You will wake up with a catheter (a soft tube in your bladder to drain urine). It usually stays in for 1 to 2 days. Some people go home with it.",
        "Your bladder may be rinsed with fluid through the catheter for a while after surgery. This helps keep blood clots from forming.",
        "The tissue that is removed is sent to a lab to be checked."
      ],
      fasting: "standard",
      meds: {
        // TODO(physician-review): confirm blood thinner wording; some surgeons perform HoLEP on continued anticoagulation/antiplatelet therapy.
        bloodThinnersNote: "Your surgeon will tell you whether to stop your blood thinner. Some people having HoLEP can keep taking certain blood thinners. Only your surgeon can decide this.",
        show: ["bloodThinners", "glp1", "diabetes", "supplements", "painRelievers", "everyday"]
      },
      bowelPrep: null,
      bring: [],
      dayOf: [],
      after: [
        "Blood in your urine may come and go for several weeks. A little more bleeding can happen about 2 to 3 weeks after surgery as the area heals. If this happens, drink more fluids and rest.",
        "Burning, a sudden need to pee, and needing to pee often are common for several weeks.",
        "Some leaking of urine is common at first. It usually gets better over weeks to months. Pelvic floor (Kegel) exercises can help.",
        "Most men have \"dry\" orgasms after this surgery. Semen goes into the bladder instead of out of the penis. This is not harmful. Erections are usually not affected.",
        // TODO(physician-review): confirm activity, lifting, and sexual activity restrictions and duration after TURP/HoLEP.
        "Do not lift more than 10 pounds, do hard exercise, or have sex for about 2 to 4 weeks, or until your surgeon says it is OK.",
        "Do not strain when you have a bowel movement. Use a stool softener if needed."
      ],
      callAfter: [
        "Your catheter stops draining urine",
        "You cannot pee after your catheter is removed"
      ],
      er: []
    },

    // ------------------------------------------------------------------
    {
      slug: "prostate-biopsy",
      category: "prostate",
      name: "Prostate biopsy",
      aka: "Also called: transrectal biopsy, transperineal biopsy, MRI fusion biopsy",
      summary: "Your doctor takes small samples of the prostate with a thin needle, using ultrasound (and sometimes an MRI) as a guide. The samples are checked for cancer. The needle goes in either through the skin between the scrotum and anus (transperineal) or through the wall of the rectum (transrectal).",
      type: "anesthesia",
      // Biopsy can be done awake (local only) or with sedation; see fasting "biopsy".
      tags: ["Office or surgery center", "Numbing or sedation"],
      facts: {
        where: "Office, surgery center, or hospital",
        anesthesia: "Numbing medicine. Some people also get sedation or anesthesia.",
        time: "About 15 to 30 minutes",
        home: "Same day"
      },
      before: [
        "Ask which type of biopsy you are having, and whether you will be awake, sedated, or asleep. This changes how you prepare.",
        "You may need a urine test before the biopsy to check for infection.",
        // TODO(physician-review): confirm risk-factor screening for resistant organisms (prior post-biopsy infection, recent antibiotics, international travel, healthcare exposure) and timeframe.
        "Tell us if you had an infection after a past biopsy, or if you took antibiotics, stayed in a hospital, or traveled outside the country in the past 6 months.",
        "If you will have sedation or anesthesia, plan for an adult to drive you home."
      ],
      day: [
        "You will lie on your side, or on your back with your legs raised.",
        "An ultrasound probe is placed in the rectum. This causes pressure, but it should not be painful.",
        "Numbing medicine is given before the samples are taken. You may hear a clicking sound as each sample is taken.",
        // TODO(physician-review): confirm typical number of cores.
        "About 12 or more small samples are usually taken.",
        // TODO(physician-review): confirm antibiotic prophylaxis wording; transperineal approaches may use no or reduced prophylaxis.
        "You may be given an antibiotic before the biopsy. Take it exactly as directed.",
        "Your team will tell you how and when you will get your results."
      ],
      fasting: "biopsy",
      meds: {
        // TODO(physician-review): confirm antithrombotic management for prostate biopsy (e.g., whether low-dose aspirin is continued).
        bloodThinnersNote: "Blood thinners are often stopped before a biopsy. Some people may keep taking low-dose aspirin. Your surgeon and the doctor who prescribes your blood thinner will decide.",
        sedationOnlyNote: "The GLP-1 and diabetes medicine instructions below matter most if you will have sedation or anesthesia. If you will be awake with only numbing medicine, ask your team what to do.",
        show: ["bloodThinners", "glp1", "diabetes", "supplements", "painRelievers", "everyday"]
      },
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
      dayOf: [],
      after: [
        "Blood in your urine and stool is common for a few days.",
        // TODO(physician-review): confirm expected duration of hematospermia wording.
        "Blood in your semen is common and can last several weeks. It is not harmful.",
        "Mild soreness is common. Acetaminophen (Tylenol) is OK.",
        "Drink plenty of fluids.",
        // TODO(physician-review): confirm activity restrictions after prostate biopsy.
        "Avoid hard exercise, heavy lifting, and bike riding for 2 to 3 days.",
        "If you had sedation or anesthesia, do not drive for 24 hours."
      ],
      callAfter: [
        "You cannot pee, or only a little comes out",
        "Heavy bleeding from the rectum, or many blood clots in your urine"
      ],
      er: [
        "A fever of {fever} or higher, shaking chills, or feeling very sick after your biopsy. Go to the emergency room right away and tell them you had a prostate biopsy. This can be a sign of a serious infection."
      ]
    },

    // ------------------------------------------------------------------
    {
      slug: "robotic-prostatectomy",
      category: "prostate",
      name: "Robotic prostatectomy (prostate removal)",
      aka: "Also called: robotic-assisted radical prostatectomy, RALP",
      summary: "Your surgeon removes the prostate and the seminal vesicles to treat prostate cancer. It is done through several small cuts in your belly, using a robotic system that your surgeon controls. Nearby lymph nodes may also be removed.",
      type: "anesthesia",
      tags: ["Hospital", "General anesthesia", "Usually 1 night"],
      facts: {
        where: "Hospital",
        anesthesia: "General anesthesia (asleep)",
        time: "About 2 to 4 hours",
        // TODO(physician-review): confirm typical length of stay (some programs discharge same day).
        home: "Usually after 1 night"
      },
      before: [
        // TODO(physician-review): confirm whether pre-op pelvic floor muscle training is recommended.
        "Start pelvic floor (Kegel) exercises now if your team recommends it. This may help with bladder control after surgery.",
        "Plan for help at home for the first week. You will go home with a catheter.",
        "Buy a stool softener and some pads or protective underwear for after your catheter comes out."
      ],
      day: [
        // TODO(physician-review): confirm typical catheter duration after prostatectomy.
        "You will wake up with a catheter (a soft tube in your bladder to drain urine). It usually stays in for about 7 to 10 days and is removed at a clinic visit.",
        // TODO(physician-review): confirm drain usage.
        "You may have a small drain (tube) near one of the cuts. It is usually removed before you go home.",
        "Your shoulders may hurt from the gas used to fill your belly during surgery. This goes away in a few days.",
        "You will be asked to get up and walk the evening of surgery."
      ],
      fasting: "standard",
      meds: {
        bloodThinnersNote: "Blood thinners are usually stopped before this surgery, but only with the OK of your surgeon and the doctor who prescribes them.",
        show: ["bloodThinners", "glp1", "diabetes", "supplements", "painRelievers", "everyday"]
      },
      bowelPrep: {
        // TODO(physician-review): bowel prep before robotic prostatectomy varies by surgeon (none vs. clear-liquid diet the day before vs. enema). Confirm.
        intro: "Some surgeons ask for a bowel prep before this surgery, and some do not. Follow your surgeon's instructions.",
        steps: [
          "The day before surgery, you may be asked to eat a light diet or drink only clear liquids.",
          "You may be asked to use one over-the-counter enema (such as Fleet) the night before or the morning of surgery.",
          "If your surgeon does not order a bowel prep, you do not need to do anything."
        ]
      },
      bring: ["Loose pants or shorts with an elastic waist, to fit over your catheter bag"],
      dayOf: [],
      after: [
        "Walk several times a day, starting the day of surgery. This helps prevent blood clots and helps your bowels start working.",
        "Catheter care: keep the bag below your bladder. Clean around the catheter where it enters your body with soap and water every day. You may use a small leg bag in the day and a larger bag at night.",
        "Pink urine, and some leaking around the catheter, are common, especially when you have a bowel movement.",
        "After the catheter comes out, leaking urine is expected. Most men slowly regain control over weeks to months. Kegel exercises help. Bring a pad to the visit when your catheter is removed.",
        "Erections can take months to a year or more to recover. Your team will talk with you about ways to help.",
        // TODO(physician-review): confirm lifting/activity restriction and duration after prostatectomy.
        "Do not lift more than 10 pounds or do hard exercise for about 4 to 6 weeks.",
        // TODO(physician-review): confirm driving restriction while catheter in place.
        "Do not drive while you have the catheter or while taking opioid pain medicine.",
        // TODO(physician-review): confirm rectal precautions (no enemas/suppositories) and duration.
        "Do not put anything in your rectum (no enemas or suppositories) until your surgeon says it is OK.",
        // TODO(physician-review): confirm showering/bathing timing for incisions.
        "You may shower. Do not soak in a bathtub, hot tub, or pool until your surgeon says it is OK."
      ],
      callAfter: [
        "Your catheter stops draining urine",
        "Your catheter falls out. Do not try to put it back in. Call right away.",
        "No bowel movement for 3 days, or your belly is swollen and you cannot pass gas"
      ],
      er: []
    },

    // ------------------------------------------------------------------
    {
      slug: "ureteroscopy",
      category: "kidney",
      name: "Ureteroscopy with stent (kidney stone surgery)",
      aka: "Also called: URS, laser lithotripsy, ureteral stent",
      summary: "Your surgeon passes a thin camera through the urethra and bladder, up into the ureter (the tube that drains the kidney) or the kidney. Stones are broken up with a laser and removed. No cuts are made on your skin. A temporary tube called a stent is often left in to help urine drain while you heal.",
      type: "anesthesia",
      tags: ["Surgery center or hospital", "General anesthesia", "Same day"],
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
        "A stent is a soft, thin plastic tube that runs from your kidney to your bladder. You cannot see it. Some stents have a string that comes out where you pee. The string lets the stent be pulled out at home or in the office.",
        "Stone pieces may be sent to a lab to find out what they are made of. This helps prevent future stones.",
        "Sometimes the ureter is too narrow to reach the stone. If so, a stent is placed to let it widen, and the stone is treated in a second surgery a few weeks later."
      ],
      fasting: "standard",
      meds: {
        show: ["bloodThinners", "glp1", "diabetes", "supplements", "painRelievers", "everyday"]
      },
      bowelPrep: null,
      bring: [],
      dayOf: [],
      after: [
        "A stent often causes needing to pee often, a sudden need to pee, burning, blood in the urine, and pain in your side or back when you pee. This is normal. It goes away after the stent comes out.",
        // TODO(physician-review): confirm stent symptom medications commonly prescribed (e.g., tamsulosin, anticholinergics, phenazopyridine).
        "Your doctor may prescribe medicine to ease stent discomfort.",
        "Drink plenty of water to help keep your urine light in color.",
        "Your stent must be removed or changed. If it stays in too long, it can get blocked, cause infection, or harm your kidney. Know when it will come out. My stent removal date: {blank}",
        "If your stent has a string, do not pull on it until you are told to. Be careful not to catch it when you wipe.",
        "Most people can go back to light activity in 1 to 2 days, as they feel able."
      ],
      callAfter: [
        "A fever while you have a stent. Call right away. This can be serious.",
        "Your stent comes out early, or its string falls off"
      ],
      er: [
        "Fever and shaking chills while you have a stent, and you cannot reach your care team right away"
      ]
    },

    // ------------------------------------------------------------------
    {
      slug: "pcnl",
      category: "kidney",
      name: "PCNL (kidney stone surgery through the back)",
      aka: "Also called: percutaneous nephrolithotomy, \"perc\"",
      summary: "Your surgeon removes large kidney stones through a small cut in your back or side. A tube is placed into the kidney, and a camera is used to break up and remove the stones.",
      type: "anesthesia",
      tags: ["Hospital", "General anesthesia", "Often 1 night"],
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
      fasting: "standard",
      meds: {
        bloodThinnersNote: "Blood thinners are usually stopped before this surgery, but only with the OK of your surgeon and the doctor who prescribes them.",
        show: ["bloodThinners", "glp1", "diabetes", "supplements", "painRelievers", "everyday"]
      },
      bowelPrep: null,
      bring: [],
      dayOf: [],
      after: [
        "Pain in your back or side is common for 1 to 2 weeks.",
        "Blood in your urine may come and go for a few weeks.",
        "If you go home with a tube in your back, you will learn how to care for it and empty the bag. Do not let it get pulled. Ask when you can shower.",
        "After a back tube is removed, some urine may leak from the site for 1 to 2 days. Cover it with a dry bandage.",
        // TODO(physician-review): confirm lifting/activity restriction and duration after PCNL.
        "Do not lift more than 10 pounds or do hard exercise for 2 weeks."
      ],
      callAfter: [
        "Your back tube falls out, stops draining, or leaks a lot",
        "Heavy bleeding from the tube site"
      ],
      er: []
    },

    // ------------------------------------------------------------------
    {
      slug: "nephrectomy",
      category: "kidney",
      name: "Robotic or laparoscopic kidney surgery (nephrectomy or partial nephrectomy)",
      aka: "Also called: radical nephrectomy, partial nephrectomy, kidney removal",
      summary: "Your surgeon removes the whole kidney (nephrectomy) or only the part with a tumor (partial nephrectomy). This is done through several small cuts in your belly or side, often using a robotic system that your surgeon controls.",
      type: "anesthesia",
      tags: ["Hospital", "General anesthesia", "1 to 2 nights"],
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
      fasting: "standard",
      meds: {
        bloodThinnersNote: "Blood thinners are usually stopped before this surgery, but only with the OK of your surgeon and the doctor who prescribes them.",
        show: ["bloodThinners", "glp1", "diabetes", "supplements", "painRelievers", "everyday"]
      },
      // TODO(physician-review): bowel prep intentionally omitted (not routinely used). Add one here if your practice uses it.
      bowelPrep: null,
      bring: [],
      dayOf: [],
      after: [
        "Walk several times a day.",
        "Pain at the cuts and in your shoulders is common. Feeling tired is common for several weeks.",
        // TODO(physician-review): confirm lifting/activity restriction and duration after nephrectomy.
        "Do not lift more than 10 pounds or do hard exercise for about 4 to 6 weeks.",
        // TODO(physician-review): confirm post-op NSAID avoidance after nephrectomy/partial nephrectomy.
        "Do not take ibuprofen, naproxen, or other NSAID pain relievers after surgery unless your surgeon says they are OK. They can harm the kidneys.",
        // TODO(physician-review): confirm delayed hematuria warning after partial nephrectomy (pseudoaneurysm/AV fistula).
        "After a partial nephrectomy, blood in your urine after you go home is not normal. Call right away. It can be a sign of bleeding from the kidney, which can happen days to weeks after surgery.",
        "Your team will check how your kidneys are working with blood tests at follow-up visits."
      ],
      callAfter: [
        "Any blood in your urine after a partial nephrectomy",
        "Your belly is swollen and you cannot pass gas, or you keep throwing up"
      ],
      er: [
        "Heavy blood in your urine with dizziness or fainting"
      ]
    }
  ]
};
