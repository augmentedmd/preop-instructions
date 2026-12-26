// Medication string normalization. Pure functions, no network or DOM.
//
// normalizeText() must stay identical to normalize() in
// rules/preoperative_medication_matcher.py: the rule regexes are written for it.
// parseMedication() keeps strength, units, route, frequency, release
// formulation, devices, and combination components as separate fields, and
// builds cleaned names for RxNorm searches.

export function normalizeText(value) {
  return String(value == null ? "" : value)
    .replace(/[®™]/g, "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

const ABBREVIATIONS = {
  hctz: "hydrochlorothiazide",
  asa: "aspirin",
  apap: "acetaminophen",
  mvi: "multivitamin",
  ntg: "nitroglycerin",
  kcl: "potassium chloride",
  mtx: "methotrexate",
  ppi: "proton pump inhibitor"
};

const UNITS = "mg|mcg|µg|ug|g|gm|gram|grams|milligrams?|micrograms?|units?|unt|iu|meq|ml|mL|%|mg/ml|units/ml|mg/dose|mcg/dose|mg/actuation|mcg/actuation|mcg/hr|mg/hr|mg/24hr";

const ROUTES = [
  ["oral", /(?<![a-z])(?:po|p\.o\.|oral(?:ly)?|by mouth|tablets?|tabs?|capsules?|caps?|odt)(?![a-z])/],
  ["subcutaneous", /(?<![a-z])(?:sc|sq|subq|subcut|subcutaneous(?:ly)?)(?![a-z])/],
  ["intravenous", /(?<![a-z])(?:iv|intravenous(?:ly)?|infusion)(?![a-z])/],
  ["intramuscular", /(?<![a-z])(?:im|intramuscular(?:ly)?)(?![a-z])/],
  ["injection", /(?<![a-z])(?:inj|injection|injectable|pen|pens|pen injector|autoinjector|auto-injector|prefilled syringe|syringe)(?![a-z])/],
  ["inhalation", /(?<![a-z])(?:inhaled|inhalation|inhaler|neb|nebulizer|nebulized|hfa|mdi|dpi)(?![a-z])/],
  ["topical", /(?<![a-z])(?:topical(?:ly)?|cream|ointment|gel|lotion)(?![a-z])/],
  ["transdermal", /(?<![a-z])(?:transdermal|patch|patches)(?![a-z])/],
  ["ophthalmic", /(?<![a-z])(?:ophthalmic|eye drops?|gtt)(?![a-z])/],
  ["nasal", /(?<![a-z])(?:nasal|intranasal|nasal spray)(?![a-z])/],
  ["rectal", /(?<![a-z])(?:rectal(?:ly)?|pr|suppository|suppositories|enema)(?![a-z])/],
  ["sublingual", /(?<![a-z])(?:sl|sublingual(?:ly)?)(?![a-z])/],
  ["vaginal", /(?<![a-z])(?:vaginal(?:ly)?)(?![a-z])/]
];

const FREQUENCIES = [
  ["once daily", /(?<![a-z0-9])(?:qd|q24h|once[ -]daily|once a day|daily|every day|qam|qhs|nightly|at bedtime|every morning|every evening)(?![a-z0-9])/],
  ["twice daily", /(?<![a-z0-9])(?:bid|b\.i\.d\.|q12h|twice[ -]daily|twice a day)(?![a-z0-9])/],
  ["three times daily", /(?<![a-z0-9])(?:tid|t\.i\.d\.|q8h|three times (?:a day|daily))(?![a-z0-9])/],
  ["four times daily", /(?<![a-z0-9])(?:qid|q\.i\.d\.|q6h|four times (?:a day|daily))(?![a-z0-9])/],
  ["weekly", /(?<![a-z0-9])(?:weekly|once (?:a|per) week|every week|q ?week|qweek|q7d)(?![a-z0-9])/],
  ["monthly", /(?<![a-z0-9])(?:monthly|once (?:a|per) month|every month|q ?month|q4w|q28d)(?![a-z0-9])/],
  ["as needed", /(?<![a-z0-9])(?:prn|as needed|as-needed)(?![a-z0-9])/]
];

const RELEASE = [
  ["extended release", /(?<![a-z])(?:er|xr|xl|sr|cr|la|cd|xrt|extended[ -]release|sustained[ -]release|controlled[ -]release|long[ -]acting|24 ?hr?)(?![a-z])/],
  ["delayed release", /(?<![a-z])(?:dr|ec|delayed[ -]release|enteric[ -]coated)(?![a-z])/],
  ["immediate release", /(?<![a-z])(?:ir|immediate[ -]release)(?![a-z])/],
  ["orally disintegrating", /(?<![a-z])(?:odt|orally disintegrating)(?![a-z])/]
];

const DEVICES = /(?<![a-z])(?:solostar|kwikpen|flexpen|flextouch|tempo pen|junior kwikpen|max solostar|pen injector|pen|pens|autoinjector|auto-injector|sureclick|prefilled syringe|vial|cartridge|penfill|inhaler|diskus|ellipta|respimat|handihaler|pump|pod|bcise)(?![a-z])/g;

// Combination strengths may use "/" or "-": "25/1000 mg", "50-12.5 mg".
const STRENGTH = new RegExp("(\\d+(?:\\.\\d+)?(?:\\s*[/-]\\s*\\d+(?:\\.\\d+)?)*)\\s*(" + UNITS + ")(?![a-z])", "gi");

// Words removed to build the search name. Formulation words are kept in
// searchName (RxNorm brand names can include them, like "Synjardy XR") and
// removed in coreName.
const NOISE = /(?<![a-z0-9])(?:take|takes|taking|tablets?|tabs?|capsules?|caps?|by mouth|po|sc|sq|subq|subcut|iv|im|sl|inj|injection|units?|unt|iu|each|per|dose|doses|every|day|days|morning|evening|night|bedtime|at|with|meals?|and|or|of|the|a|an|q\d+h|qd|qam|qhs|bid|tid|qid|prn|as needed|daily|weekly|monthly|once|twice|times|mg|mcg|ml|g|meq|%|x|#\d+)(?![a-z0-9])/g;

function firstMatch(table, text) {
  for (const [label, re] of table) if (re.test(text)) return label;
  return null;
}

function expandAbbreviations(text) {
  return text.replace(/(?<![a-z0-9])([a-z]{3,4})(?![a-z0-9])/g, (m) => ABBREVIATIONS[m] || m);
}

// Pulls "RXCUI: 12345" and "NDC 00003-0894-21" style identifiers out of a line.
export function extractIdentifiers(line) {
  const text = String(line || "");
  const rx = /(?<![a-z0-9])rx\s*cui\s*[:#]?\s*(\d{1,8})(?![0-9])/i.exec(text);
  const ndc = /(?<![a-z0-9])ndc\s*[:#]?\s*(\d{4,5}-\d{3,4}-\d{1,2}|\d{10,11})(?![0-9-])/i.exec(text);
  let rest = text;
  if (rx) rest = rest.replace(rx[0], " ");
  if (ndc) rest = rest.replace(ndc[0], " ");
  return { rxcui: rx ? rx[1] : null, ndc: ndc ? ndc[1] : null, text: rest.replace(/\s+/g, " ").trim() };
}

// NDC to the 11-digit 5-4-2 form RxNav accepts. Returns null when the hyphen
// pattern is missing and the length is not already 11 digits.
export function ndcTo11(ndc) {
  const s = String(ndc || "").trim();
  const parts = s.split("-");
  if (parts.length === 3) {
    const [a, b, c] = parts;
    return a.padStart(5, "0") + b.padStart(4, "0") + c.padStart(2, "0");
  }
  return /^\d{11}$/.test(s) ? s : null;
}

function splitComponents(name) {
  // Combination products: "losartan/hydrochlorothiazide", "losartan-HCTZ",
  // "empagliflozin and metformin", "aspirin + dipyridamole".
  const parts = name.split(/\s*(?:\/|\+|(?<![a-z])and(?![a-z])|(?<![a-z])with(?![a-z])|(?<=[a-z]{3})-(?=[a-z]{3}))\s*/)
    .map((p) => p.trim())
    .filter((p) => p && /[a-z]/.test(p));
  return parts.length > 1 ? parts : [];
}

export function parseMedication(original) {
  const normalized = normalizeText(original);
  const strengths = [];
  normalized.replace(STRENGTH, (m, value, unit) => {
    strengths.push({ value: value.replace(/\s+/g, "").replace(/-/g, "/"), unit: unit.toLowerCase() });
    return m;
  });
  const route = firstMatch(ROUTES, normalized);
  const frequency = firstMatch(FREQUENCIES, normalized);
  const prn = /(?<![a-z0-9])(?:prn|as needed)(?![a-z0-9])/.test(normalized);
  const release = firstMatch(RELEASE, normalized);
  const devices = Array.from(new Set((normalized.match(DEVICES) || []).map((d) => d.trim())));

  const expanded = expandAbbreviations(normalized);
  let searchName = expanded
    .replace(STRENGTH, " ")
    .replace(/\(.*?\)/g, " ")
    .replace(DEVICES, " ")
    .replace(NOISE, " ")
    .replace(/[,;:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  for (const [, re] of ROUTES) searchName = searchName.replace(new RegExp(re.source, "g"), " ");
  searchName = searchName.replace(/\s+/g, " ").replace(/^[\s\-/]+|[\s\-/]+$/g, "").trim();
  let coreName = searchName;
  for (const [, re] of RELEASE) coreName = coreName.replace(new RegExp(re.source, "g"), " ");
  coreName = coreName.replace(/(?<![a-z0-9.])\d+(?:\.\d+)?(?:[/-]\d+(?:\.\d+)?)*(?![a-z0-9])/g, " ");
  coreName = coreName.replace(/\s+/g, " ").replace(/^[\s\-/]+|[\s\-/]+$/g, "").trim();
  // "and"/"with" are noise words for searching but join combination ingredients.
  const joined = expanded.replace(STRENGTH, " ").replace(/\(.*?\)/g, " ").replace(DEVICES, " ")
    .replace(/(?<![a-z0-9.])\d+(?:\.\d+)?(?:[/-]\d+(?:\.\d+)?)*(?![a-z0-9])/g, " ").replace(/\s+/g, " ").trim();
  const components = splitComponents(joined).map((part) => {
    let p = part.replace(NOISE, " ");
    for (const [, re] of ROUTES.concat(RELEASE)) p = p.replace(new RegExp(re.source, "g"), " ");
    return p.replace(/\s+/g, " ").trim();
  }).filter((p) => /[a-z]{3}/.test(p));

  return {
    original: String(original == null ? "" : original),
    normalized,
    expanded,
    searchName,
    coreName,
    components: components.length > 1 ? components : [],
    strengths,
    route,
    frequency,
    prn,
    release,
    devices
  };
}
