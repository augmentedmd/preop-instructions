/*
 * Medication hold rules for the pre-op packet builder.
 *
 * Staff paste the patient's medication list. Each line is matched against
 * `drugs` (generic and brand names, whole words, any case). The matched
 * drug's class in `rules` decides the suggested plan. Staff review and can
 * edit every suggestion before printing.
 *
 * Rule fields:
 *   label    Staff-facing class name shown in the builder.
 *   section  Packet medicine section this class turns on (see procedures.js
 *            shared.meds): bloodThinners, glp1, diabetes, supplements,
 *            painRelievers, or everyday.
 *   kind     stop        Stop `days` days before surgery (no doses on those
 *                        days or on the morning of surgery).
 *            skipMorning Take as usual through the day before; skip the
 *                        morning of surgery.
 *            dayBefore   Last dose the morning of the day before surgery.
 *            reduce      Smaller dose the night before (staff fill in units).
 *            take        Keep taking, including the morning of surgery.
 *            ask         No default; the prescriber decides.
 *   days     Number, or { low, high } by the procedure's bleeding risk.
 *   daysKidney  Same, used instead of `days` when the kidney box is checked.
 *   weekly   true for once-a-week medicines (prints "no later than" a date).
 *   detail   Optional patient-facing text for "What to do".
 *   restart  Patient-facing text for "When to start again".
 *   staff    Staff-only cautions shown in the builder, never printed.
 *   byRisk   { low: {...}, high: {...} } fields that replace the above.
 *   byGlp1   { hold: {...} } fields used when the clinic's GLP-1 policy is
 *            "hold".
 *
 * Rules are listed from most to least important. When one line names more
 * than one drug (for example a combination pill), the first rule wins. A
 * name inside a longer matched name is ignored ("semaglutide" inside "oral
 * semaglutide", "vitamin" inside "vitamin e").
 *
 * Every rule here needs physician review before use with patients.
 */
window.PREOP_MEDS = {
  rules: {
    // TODO(physician-review): warfarin 5 days, INR check, and bridging per prescriber.
    warfarin: {
      label: "Blood thinner (warfarin)",
      section: "bloodThinners",
      kind: "stop",
      days: 5,
      detail: "Stop 5 days before surgery. You may need a blood test (INR) before surgery.",
      restart: "When your surgeon says it is safe",
      staff: ["Prescriber decides on bridging (e.g., enoxaparin) and the INR check.", "Low-bleeding-risk cases are sometimes done on warfarin. Confirm with the surgeon."]
    },
    // TODO(physician-review): DOAC timing from the PAUSE trial (low bleeding risk 1 day, high 2 days off; dabigatran with CrCl < 50: 2 and 4 days).
    doacXa: {
      label: "Blood thinner (factor Xa inhibitor)",
      section: "bloodThinners",
      kind: "stop",
      days: { low: 1, high: 2 },
      restart: "When your surgeon says it is safe",
      staff: ["Timing assumes normal kidney function. Confirm with the prescriber."]
    },
    dabigatran: {
      label: "Blood thinner (dabigatran)",
      section: "bloodThinners",
      kind: "stop",
      days: { low: 1, high: 2 },
      daysKidney: { low: 2, high: 4 },
      restart: "When your surgeon says it is safe",
      staff: ["Timing depends on kidney function. Check the CrCl box if under 50 mL/min."]
    },
    // TODO(physician-review): therapeutic LMWH last dose about 24 hours before (often half dose).
    lmwh: {
      label: "Blood thinner shot (heparin type)",
      section: "bloodThinners",
      kind: "dayBefore",
      detail: "Take your last shot on the morning of the day before surgery. Your prescriber may lower that dose.",
      restart: "When your surgeon says it is safe",
      staff: ["Timing is for treatment doses. Preventive doses may be timed differently.", "Prescriber may give half the dose for the last shot."]
    },
    fondaparinux: {
      label: "Blood thinner shot (fondaparinux)",
      section: "bloodThinners",
      kind: "ask",
      staff: ["Long-acting. The prescriber must set the timing."]
    },
    // TODO(physician-review): P2Y12 inhibitor hold times (clopidogrel 5, ticagrelor 5, prasugrel 7 days).
    clopidogrel: {
      label: "Antiplatelet (clopidogrel)",
      section: "bloodThinners",
      kind: "stop",
      days: 5,
      restart: "When your surgeon says it is safe",
      staff: ["If a heart stent was placed in the past 12 months, do not stop without the cardiologist."]
    },
    ticagrelor: {
      label: "Antiplatelet (ticagrelor)",
      section: "bloodThinners",
      kind: "stop",
      days: 5,
      restart: "When your surgeon says it is safe",
      staff: ["If a heart stent was placed in the past 12 months, do not stop without the cardiologist."]
    },
    prasugrel: {
      label: "Antiplatelet (prasugrel)",
      section: "bloodThinners",
      kind: "stop",
      days: 7,
      restart: "When your surgeon says it is safe",
      staff: ["If a heart stent was placed in the past 12 months, do not stop without the cardiologist."]
    },
    // TODO(physician-review): cilostazol hold (3 days used here).
    cilostazol: {
      label: "Antiplatelet (cilostazol)",
      section: "bloodThinners",
      kind: "stop",
      days: 3,
      restart: "When your surgeon says it is safe"
    },
    vorapaxar: {
      label: "Antiplatelet (vorapaxar)",
      section: "bloodThinners",
      kind: "ask",
      staff: ["Very long-acting. The prescriber must decide."]
    },
    // TODO(physician-review): aspirin continued for low-bleeding-risk cases; 7-day hold for high-risk cases when not required for a stent or stroke.
    aspirin: {
      label: "Antiplatelet (aspirin)",
      section: "bloodThinners",
      byRisk: {
        low: {
          kind: "take",
          detail: "Keep taking it, unless your surgeon tells you otherwise.",
          staff: ["Usually continued for this procedure. Confirm with the surgeon."]
        },
        high: {
          kind: "stop",
          days: 7,
          restart: "When your surgeon says it is safe",
          staff: ["If aspirin is for a heart stent, stroke, or vascular disease, confirm with the cardiologist or prescriber before stopping."]
        }
      }
    },

    // TODO(physician-review): SGLT2 inhibitors per FDA labeling (3 days; ertugliflozin 4 days).
    sglt2: {
      label: "Diabetes / heart failure (SGLT2 inhibitor)",
      section: "diabetes",
      kind: "stop",
      days: 3,
      detail: "Stop 3 days before surgery. This lowers the risk of a serious problem called ketoacidosis.",
      restart: "When you are eating and drinking normally, unless your surgeon says otherwise",
      staff: ["Also used for heart failure and kidney disease. The same hold applies."]
    },
    sglt2Ertu: {
      label: "Diabetes (ertugliflozin, SGLT2 inhibitor)",
      section: "diabetes",
      kind: "stop",
      days: 4,
      detail: "Stop 4 days before surgery. This lowers the risk of a serious problem called ketoacidosis.",
      restart: "When you are eating and drinking normally, unless your surgeon says otherwise"
    },
    insulinOther: {
      label: "Insulin (premixed, combination, or pump)",
      section: "diabetes",
      kind: "ask",
      staff: ["Premixed insulin, combination pens, and pumps need a plan from the prescriber or anesthesia."]
    },
    // TODO(physician-review): basal insulin commonly 75-80% the night before; confirm the local protocol.
    insulinBasal: {
      label: "Long-acting insulin",
      section: "diabetes",
      kind: "reduce",
      detail: "Take a smaller dose the night before surgery. Your team will tell you how much.",
      restart: "Your usual dose, when you are eating normally",
      staff: ["Fill in the night-before dose (often about 75-80% of usual). Morning-of-surgery dose per protocol."]
    },
    insulinMeal: {
      label: "Mealtime insulin",
      section: "diabetes",
      kind: "skipMorning",
      detail: "Do not take it while you are not eating. Skip it on the morning of surgery.",
      restart: "When you are eating normally"
    },
    // TODO(physician-review): GLP-1 receptor agonists per the 2024 multisociety guidance (continue for most patients). Clinics that hold use weekly 1 week before, daily on the day of surgery.
    glp1Weekly: {
      label: "GLP-1 medicine (weekly shot)",
      section: "glp1",
      kind: "take",
      detail: "Keep taking it. Your team may ask you to drink only clear liquids the day before surgery.",
      staff: ["Higher risk (starting or raising the dose, high dose, nausea or bloating): consider a clear-liquid diet for 24 hours or holding the dose, per anesthesia."],
      byGlp1: {
        hold: {
          kind: "stop",
          days: 7,
          weekly: true,
          detail: "Skip your weekly shot in the 7 days before surgery.",
          restart: "Your next usual dose after surgery, when you are eating normally",
          staff: ["If taken for diabetes, check blood sugar control while the dose is held."]
        }
      }
    },
    glp1Daily: {
      label: "GLP-1 medicine (daily)",
      section: "glp1",
      kind: "take",
      detail: "Keep taking it. Your team may ask you to drink only clear liquids the day before surgery.",
      staff: ["Higher risk (starting or raising the dose, high dose, nausea or bloating): consider a clear-liquid diet for 24 hours or holding the dose, per anesthesia."],
      byGlp1: {
        hold: {
          kind: "skipMorning",
          restart: "When you are eating normally",
          staff: []
        }
      }
    },
    // TODO(physician-review): metformin and other oral agents held on the morning of surgery.
    metformin: {
      label: "Diabetes pill (metformin)",
      section: "diabetes",
      kind: "skipMorning",
      restart: "When you are eating and drinking normally"
    },
    sulfonylurea: {
      label: "Diabetes pill (sulfonylurea)",
      section: "diabetes",
      kind: "skipMorning",
      restart: "When you are eating and drinking normally",
      staff: ["Can cause low blood sugar while fasting."]
    },
    otherOralDiabetes: {
      label: "Diabetes pill",
      section: "diabetes",
      kind: "skipMorning",
      restart: "When you are eating and drinking normally"
    },

    // TODO(physician-review): phentermine hold (4 days used here).
    phentermine: {
      label: "Weight-loss medicine (phentermine)",
      section: "supplements",
      kind: "stop",
      days: 4,
      restart: "When your surgeon says it is OK"
    },
    // TODO(physician-review): estrogen / SERM handling before major surgery (clot risk); prescriber decides.
    hormoneClot: {
      label: "Estrogen or SERM (clot risk)",
      section: "everyday",
      byRisk: {
        low: { kind: "take" },
        high: { kind: "ask", staff: ["Raises clot risk. The prescriber may stop it about 4 weeks before major surgery."] }
      }
    },
    immune: {
      label: "Immune-suppressing medicine",
      section: "everyday",
      kind: "ask",
      staff: ["Timing depends on the medicine and dosing schedule. Ask the prescriber (e.g., rheumatology or transplant)."]
    },
    maoi: {
      label: "MAO inhibitor",
      section: "everyday",
      kind: "ask",
      staff: ["Interacts with anesthesia drugs. Tell anesthesia; do not stop without the prescriber."]
    },
    lithium: {
      label: "Lithium",
      section: "everyday",
      kind: "ask",
      staff: ["Often held 1-2 days before major surgery. Ask the prescriber."]
    },
    buprenorphine: {
      label: "Buprenorphine",
      section: "everyday",
      kind: "take",
      detail: "Keep taking it, unless your team tells you otherwise. Tell the anesthesia team.",
      staff: ["Usually continued. Tell anesthesia so pain control can be planned."]
    },

    // TODO(physician-review): NSAID hold (7 days used here; ibuprofen is sometimes 1-3 days, and celecoxib is sometimes continued).
    nsaid: {
      label: "NSAID pain reliever",
      section: "painRelievers",
      kind: "stop",
      days: 7,
      restart: "When your surgeon says it is OK"
    },
    // TODO(physician-review): supplements with bleeding risk held 7 days.
    supplementBleed: {
      label: "Supplement (bleeding risk)",
      section: "supplements",
      kind: "stop",
      days: 7,
      restart: "When your surgeon says it is OK"
    },
    // TODO(physician-review): plain vitamins and minerals continued until the day before.
    vitamin: {
      label: "Vitamin or mineral",
      section: "supplements",
      kind: "skipMorning",
      restart: "After surgery, as usual"
    },

    // TODO(physician-review): ACE inhibitors / ARBs and diuretics held on the morning of surgery.
    aceArb: {
      label: "Blood pressure (ACE inhibitor or ARB)",
      section: "everyday",
      kind: "skipMorning",
      restart: "The day after surgery, unless told otherwise"
    },
    diuretic: {
      label: "Water pill (diuretic)",
      section: "everyday",
      kind: "skipMorning",
      restart: "The day after surgery, unless told otherwise"
    },
    // TODO(physician-review): PDE5 inhibitors skipped on the morning of surgery.
    pde5: {
      label: "PDE5 inhibitor",
      section: "everyday",
      kind: "skipMorning",
      restart: "When your surgeon says it is OK",
      staff: ["Tell anesthesia. Some prefer a 24-48 hour hold, especially for tadalafil."]
    },
    stimulant: {
      label: "Stimulant (ADHD)",
      section: "everyday",
      kind: "skipMorning",
      restart: "The day after surgery"
    },
    steroid: {
      label: "Steroid",
      section: "everyday",
      kind: "take",
      detail: "Keep taking it, including the morning of surgery. Tell the anesthesia team.",
      staff: ["Tell anesthesia; the patient may need a stress dose."]
    },
    inhaler: {
      label: "Inhaler or breathing medicine",
      section: "everyday",
      kind: "take",
      detail: "Use it as usual on the morning of surgery, and bring it with you."
    },
    keepTaking: {
      label: "Keep taking",
      section: "everyday",
      kind: "take"
    },
    acetaminophen: {
      label: "Acetaminophen",
      section: "painRelievers",
      kind: "take",
      detail: "OK to keep taking."
    }
  },

  // names: generic first, then brands and common list abbreviations.
  drugs: [
    { cls: "warfarin", names: ["warfarin", "coumadin", "jantoven"] },
    { cls: "doacXa", names: ["apixaban", "eliquis"] },
    { cls: "doacXa", names: ["rivaroxaban", "xarelto"] },
    { cls: "doacXa", names: ["edoxaban", "savaysa"] },
    { cls: "dabigatran", names: ["dabigatran", "pradaxa"] },
    { cls: "lmwh", names: ["enoxaparin", "lovenox"] },
    { cls: "lmwh", names: ["dalteparin", "fragmin"] },
    { cls: "fondaparinux", names: ["fondaparinux", "arixtra"] },
    { cls: "clopidogrel", names: ["clopidogrel", "plavix"] },
    { cls: "ticagrelor", names: ["ticagrelor", "brilinta"] },
    { cls: "prasugrel", names: ["prasugrel", "effient"] },
    { cls: "cilostazol", names: ["cilostazol", "pletal"] },
    { cls: "vorapaxar", names: ["vorapaxar", "zontivity"] },
    { cls: "aspirin", names: ["aspirin", "asa", "ecotrin", "bayer", "baby aspirin", "aggrenox", "dipyridamole", "excedrin", "yosprala", "durlaza"] },

    { cls: "sglt2", names: ["empagliflozin", "jardiance", "synjardy", "glyxambi", "trijardy"] },
    { cls: "sglt2", names: ["dapagliflozin", "farxiga", "xigduo", "qtern"] },
    { cls: "sglt2", names: ["canagliflozin", "invokana", "invokamet"] },
    { cls: "sglt2", names: ["bexagliflozin", "brenzavvy"] },
    { cls: "sglt2", names: ["sotagliflozin", "inpefa"] },
    { cls: "sglt2Ertu", names: ["ertugliflozin", "steglatro", "segluromet", "steglujan"] },
    { cls: "insulinOther", names: ["70/30", "75/25", "50/50", "humalog mix", "novolog mix", "soliqua", "xultophy", "insulin pump", "omnipod", "medtronic pump", "insulin"] },
    { cls: "insulinBasal", names: ["insulin glargine", "glargine", "lantus", "basaglar", "toujeo", "semglee", "rezvoglar"] },
    { cls: "insulinBasal", names: ["insulin detemir", "detemir", "levemir"] },
    { cls: "insulinBasal", names: ["insulin degludec", "degludec", "tresiba"] },
    { cls: "insulinBasal", names: ["nph", "humulin n", "novolin n", "insulin isophane"] },
    { cls: "insulinMeal", names: ["insulin lispro", "lispro", "humalog", "admelog", "lyumjev"] },
    { cls: "insulinMeal", names: ["insulin aspart", "aspart", "novolog", "fiasp"] },
    { cls: "insulinMeal", names: ["insulin glulisine", "glulisine", "apidra"] },
    { cls: "insulinMeal", names: ["regular insulin", "humulin r", "novolin r", "afrezza"] },
    { cls: "glp1Daily", names: ["rybelsus", "oral semaglutide"] },
    { cls: "glp1Weekly", names: ["semaglutide", "ozempic", "wegovy"] },
    { cls: "glp1Weekly", names: ["tirzepatide", "mounjaro", "zepbound"] },
    { cls: "glp1Weekly", names: ["dulaglutide", "trulicity"] },
    { cls: "glp1Weekly", names: ["exenatide er", "bydureon"] },
    { cls: "glp1Daily", names: ["liraglutide", "victoza", "saxenda"] },
    { cls: "glp1Daily", names: ["exenatide", "byetta"] },
    { cls: "glp1Daily", names: ["lixisenatide", "adlyxin"] },
    { cls: "metformin", names: ["metformin", "glucophage", "glumetza", "fortamet", "riomet", "janumet", "jentadueto", "kombiglyze", "kazano", "actoplus met"] },
    { cls: "sulfonylurea", names: ["glipizide", "glucotrol", "glyburide", "micronase", "diabeta", "glynase", "glimepiride", "amaryl"] },
    { cls: "otherOralDiabetes", names: ["sitagliptin", "januvia", "linagliptin", "tradjenta", "saxagliptin", "onglyza", "alogliptin", "nesina"] },
    { cls: "otherOralDiabetes", names: ["pioglitazone", "actos", "repaglinide", "prandin", "nateglinide", "starlix", "acarbose", "precose"] },

    { cls: "phentermine", names: ["phentermine", "adipex", "lomaira", "qsymia"] },
    { cls: "hormoneClot", names: ["estradiol", "estrogen", "premarin", "conjugated estrogens", "raloxifene", "evista", "tamoxifen", "oral contraceptive", "birth control pill"] },
    { cls: "immune", names: ["methotrexate", "adalimumab", "humira", "etanercept", "enbrel", "infliximab", "remicade", "tofacitinib", "xeljanz", "upadacitinib", "rinvoq", "baricitinib", "olumiant", "tacrolimus", "prograf", "mycophenolate", "cellcept", "myfortic", "azathioprine", "imuran", "cyclosporine", "sirolimus", "leflunomide", "arava", "ustekinumab", "stelara", "secukinumab", "cosentyx", "rituximab", "abatacept", "orencia"] },
    { cls: "maoi", names: ["phenelzine", "nardil", "tranylcypromine", "parnate", "isocarboxazid", "marplan", "selegiline", "emsam", "rasagiline", "azilect"] },
    { cls: "lithium", names: ["lithium", "lithobid"] },
    { cls: "buprenorphine", names: ["buprenorphine", "suboxone", "subutex", "zubsolv", "sublocade", "brixadi", "butrans", "belbuca"] },

    { cls: "nsaid", names: ["ibuprofen", "advil", "motrin", "naproxen", "aleve", "naprosyn", "anaprox", "meloxicam", "mobic", "diclofenac", "voltaren", "arthrotec", "celecoxib", "celebrex", "ketorolac", "toradol", "indomethacin", "indocin", "nabumetone", "etodolac", "piroxicam", "feldene", "oxaprozin", "daypro", "ketoprofen", "sulindac", "salsalate", "diflunisal"] },
    { cls: "supplementBleed", names: ["fish oil", "omega 3", "omega-3", "lovaza", "vascepa", "icosapent", "krill oil", "vitamin e", "garlic", "ginkgo", "ginseng", "turmeric", "curcumin", "st john's wort", "st johns wort", "ginger", "feverfew", "saw palmetto", "kava", "valerian", "echinacea", "glucosamine", "chondroitin", "red yeast rice", "dong quai", "cbd", "cannabidiol", "flaxseed", "bilberry", "green tea extract", "nattokinase"] },
    { cls: "vitamin", names: ["multivitamin", "vitamin", "centrum", "vitamin d", "vitamin d3", "cholecalciferol", "ergocalciferol", "calcium", "vitamin b12", "b12", "cyanocobalamin", "folic acid", "folate", "iron", "ferrous sulfate", "ferrous gluconate", "magnesium", "potassium chloride", "klor-con", "vitamin c", "zinc", "biotin", "probiotic", "melatonin"] },

    { cls: "aceArb", names: ["lisinopril", "zestril", "prinivil", "zestoretic", "enalapril", "vasotec", "ramipril", "altace", "benazepril", "lotensin", "lotrel", "quinapril", "accupril", "captopril", "fosinopril", "perindopril", "trandolapril", "moexipril"] },
    { cls: "aceArb", names: ["losartan", "cozaar", "hyzaar", "valsartan", "diovan", "exforge", "entresto", "sacubitril", "irbesartan", "avapro", "olmesartan", "benicar", "azor", "tribenzor", "candesartan", "atacand", "telmisartan", "micardis", "azilsartan", "edarbi", "edarbyclor"] },
    { cls: "diuretic", names: ["furosemide", "lasix", "torsemide", "demadex", "soaanz", "bumetanide", "bumex", "hydrochlorothiazide", "hctz", "microzide", "chlorthalidone", "spironolactone", "aldactone", "triamterene", "dyazide", "maxzide", "metolazone", "indapamide", "eplerenone", "inspra", "amiloride", "acetazolamide"] },
    { cls: "pde5", names: ["sildenafil", "viagra", "revatio", "tadalafil", "cialis", "adcirca", "vardenafil", "levitra", "avanafil", "stendra"] },
    { cls: "stimulant", names: ["amphetamine", "adderall", "dextroamphetamine", "lisdexamfetamine", "vyvanse", "methylphenidate", "ritalin", "concerta", "focalin", "dexmethylphenidate"] },
    { cls: "steroid", names: ["prednisone", "prednisolone", "methylprednisolone", "medrol", "hydrocortisone", "cortef", "dexamethasone", "decadron", "fludrocortisone"] },
    { cls: "inhaler", names: ["inhaler", "albuterol", "proair", "ventolin", "proventil", "levalbuterol", "xopenex", "advair", "wixela", "fluticasone salmeterol", "symbicort", "breyna", "budesonide formoterol", "dulera", "breo", "trelegy", "spiriva", "tiotropium", "incruse", "anoro", "stiolto", "flovent", "arnuity", "pulmicort", "qvar", "asmanex", "ipratropium", "atrovent", "combivent", "duoneb", "nebulizer", "montelukast", "singulair"] },
    { cls: "acetaminophen", names: ["acetaminophen", "tylenol", "paracetamol", "apap"] },
    // TODO(physician-review): medicines continued through the morning of surgery.
    { cls: "keepTaking", names: [
      "metoprolol", "lopressor", "toprol", "atenolol", "tenormin", "carvedilol", "coreg", "bisoprolol", "propranolol", "inderal", "nebivolol", "bystolic", "labetalol", "nadolol",
      "amlodipine", "norvasc", "diltiazem", "cardizem", "verapamil", "nifedipine", "procardia", "felodipine", "hydralazine", "clonidine", "catapres", "isosorbide", "imdur", "nitroglycerin", "ranolazine", "ranexa",
      "amiodarone", "digoxin", "flecainide", "sotalol", "dofetilide", "tikosyn", "dronedarone", "multaq",
      "atorvastatin", "lipitor", "rosuvastatin", "crestor", "simvastatin", "zocor", "pravastatin", "lovastatin", "pitavastatin", "ezetimibe", "zetia", "fenofibrate", "repatha", "praluent",
      "levothyroxine", "synthroid", "levoxyl", "unithroid", "euthyrox", "liothyronine", "cytomel", "armour thyroid", "methimazole",
      "levetiracetam", "keppra", "lamotrigine", "lamictal", "divalproex", "depakote", "valproic acid", "carbamazepine", "tegretol", "oxcarbazepine", "trileptal", "phenytoin", "dilantin", "topiramate", "topamax", "lacosamide", "vimpat", "zonisamide",
      "gabapentin", "neurontin", "pregabalin", "lyrica",
      "sertraline", "zoloft", "fluoxetine", "prozac", "citalopram", "celexa", "escitalopram", "lexapro", "paroxetine", "paxil", "venlafaxine", "effexor", "desvenlafaxine", "duloxetine", "cymbalta", "bupropion", "wellbutrin", "mirtazapine", "remeron", "trazodone", "amitriptyline", "nortriptyline", "buspirone",
      "quetiapine", "seroquel", "aripiprazole", "abilify", "olanzapine", "zyprexa", "risperidone", "risperdal", "haloperidol", "lurasidone", "ziprasidone",
      "alprazolam", "xanax", "lorazepam", "ativan", "clonazepam", "klonopin", "diazepam", "valium", "zolpidem", "ambien",
      "carbidopa", "levodopa", "sinemet", "ropinirole", "pramipexole", "donepezil", "aricept", "memantine",
      "oxycodone", "percocet", "oxycontin", "hydrocodone", "norco", "vicodin", "tramadol", "ultram", "morphine", "hydromorphone", "dilaudid", "methadone", "tapentadol", "fentanyl patch",
      "omeprazole", "prilosec", "pantoprazole", "protonix", "esomeprazole", "nexium", "lansoprazole", "prevacid", "rabeprazole", "famotidine", "pepcid", "ondansetron", "zofran",
      "tamsulosin", "flomax", "alfuzosin", "uroxatral", "silodosin", "rapaflo", "doxazosin", "cardura", "terazosin", "finasteride", "proscar", "propecia", "dutasteride", "avodart", "jalyn",
      "oxybutynin", "ditropan", "tolterodine", "detrol", "solifenacin", "vesicare", "trospium", "darifenacin", "fesoterodine", "toviaz", "mirabegron", "myrbetriq", "vibegron", "gemtesa",
      "allopurinol", "zyloprim", "febuxostat", "colchicine", "potassium citrate", "urocit-k",
      "loratadine", "claritin", "cetirizine", "zyrtec", "fexofenadine", "allegra", "fluticasone nasal", "flonase",
      "hydroxychloroquine", "plaquenil", "alendronate", "fosamax", "testosterone", "leuprolide", "lupron", "bicalutamide", "enzalutamide", "xtandi", "abiraterone", "zytiga", "apalutamide", "erleada", "darolutamide", "nubeqa", "relugolix", "orgovyx"
    ] }
  ]
};
