// Builds a medication identity from an RxCUI: product concept, active
// ingredients, brand names, and dose-form variants. Uses RxNorm term types
// IN, PIN, MIN, SCD, SBD, BN, GPCK, BPCK, and the dose-form groupings SCDF
// and SBDF. The product-level RxCUI and formulation are kept, because the
// ingredient alone can be insufficient (oral vs injectable semaglutide).

const PRODUCT_TTYS = ["SCD", "SBD", "GPCK", "BPCK"];

export function routeOfDoseForm(df) {
  const s = String(df || "").toLowerCase();
  if (/inhal|nebul/.test(s)) return "inhalation";
  if (/ophthalmic/.test(s)) return "ophthalmic";
  if (/nasal/.test(s)) return "nasal";
  if (/rectal|suppositor|enema/.test(s)) return "rectal";
  if (/vaginal/.test(s)) return "vaginal";
  if (/transdermal|patch/.test(s)) return "transdermal";
  if (/topical|cream|ointment|gel|lotion|foam|shampoo|paste/.test(s) && !/oral gel/.test(s)) return "topical";
  if (/sublingual|buccal/.test(s)) return "sublingual";
  if (/inject|injector|syringe|cartridge|prefilled|implant|intravenous|infusion/.test(s)) return "injection";
  if (/oral|tablet|capsule|pill|chewable|lozenge|granule|syrup|elixir|solution|suspension|powder/.test(s)) return "oral";
  return null;
}

export function releaseOf(name) {
  const s = String(name || "").toLowerCase();
  if (/extended release|24 hr|12 hr/.test(s)) return "extended release";
  if (/delayed release/.test(s)) return "delayed release";
  return null;
}

const ROUTE_ADJECTIVE = {
  oral: "oral", injection: "injectable", topical: "topical", transdermal: "transdermal",
  inhalation: "inhaled", ophthalmic: "ophthalmic", nasal: "nasal", rectal: "rectal", sublingual: "sublingual", vaginal: "vaginal"
};

// Splits a dose-form-level name like "hydrochlorothiazide / losartan Oral
// Tablet [Hyzaar]" into ingredients, dose form, and brand.
export function parseFormName(name, doseForms) {
  let s = String(name || "");
  const brand = (/\[(.+?)\]\s*$/.exec(s) || [])[1] || null;
  s = s.replace(/\s*\[.+?\]\s*$/, "").trim();
  const df = (doseForms || []).slice().sort((a, b) => b.length - a.length).find((d) => s.toLowerCase().endsWith(d.toLowerCase())) || null;
  let ingredientPart = df ? s.slice(0, s.length - df.length).trim() : s;
  ingredientPart = ingredientPart.replace(/\b(extended|delayed) release\b/ig, "").trim();
  return {
    brand,
    doseForm: df || s,
    ingredients: ingredientPart.split(/\s+\/\s+/).map((x) => x.trim()).filter(Boolean),
    release: releaseOf(s)
  };
}

// Text the regex library understands, built from RxNorm data only:
// "<route> <ingredient / ingredient> <release>", e.g. "injectable semaglutide".
export function descriptorFor(variant) {
  const parts = [];
  if (variant.route && ROUTE_ADJECTIVE[variant.route]) parts.push(ROUTE_ADJECTIVE[variant.route]);
  parts.push(variant.ingredients.join(" / "));
  if (variant.release) parts.push(variant.release);
  let text = parts.join(" ");
  if (/insulin regular/.test(variant.ingredients.join(" ")) && /\b500 unt\/ml\b/i.test(variant.productName || "")) text += " u-500";
  return text.replace(/,/g, " ").replace(/\s+/g, " ").trim();
}

function strengthTokens(parsed) {
  const out = [];
  const unitMap = { mg: "MG", mcg: "MCG", "µg": "MCG", ug: "MCG", g: "GM", gm: "GM", units: "UNT", unit: "UNT", unt: "UNT", iu: "UNT", meq: "MEQ", ml: "ML" };
  for (const s of parsed.strengths || []) {
    const unit = unitMap[s.unit] || null;
    for (const v of s.value.split("/")) out.push({ value: v, unit });
  }
  return out;
}

function nameHasStrength(name, tok) {
  const esc = tok.value.replace(".", "\\.");
  const re = tok.unit ? new RegExp("(?<![0-9.])" + esc + " " + tok.unit + "\\b") : new RegExp("(?<![0-9.])" + esc + "(?![0-9])");
  return re.test(name);
}

function sameSet(a, b) {
  const x = new Set(a.map((s) => s.toLowerCase()));
  const y = new Set(b.map((s) => s.toLowerCase()));
  return x.size === y.size && [...x].every((v) => y.has(v));
}

// Resolves an RxCUI to an identity. parsed (from parseMedication) narrows
// dose-form variants and picks a product-level concept when the strength
// matches exactly one.
export async function resolveIdentity(client, rxcui, parsed) {
  const props = await client.properties(rxcui);
  if (!props || !props.tty) return null;
  const rel = await client.allRelated(rxcui);
  const doseForms = (rel.DF || []).map((d) => d.name);
  const brandNames = (rel.BN || []).map((b) => b.name);
  let ingredientConcepts = (rel.IN || []).map((c) => ({ rxcui: c.rxcui, name: c.name, tty: "IN" }));
  const preciseConcepts = (rel.PIN || []).map((c) => ({ rxcui: c.rxcui, name: c.name, tty: "PIN" }));
  const multiConcepts = (rel.MIN || []).map((c) => ({ rxcui: c.rxcui, name: c.name, tty: "MIN" }));
  if (props.tty === "IN") ingredientConcepts = [{ rxcui: props.rxcui, name: props.name, tty: "IN" }];
  if (props.tty === "BN" && !brandNames.includes(props.name)) brandNames.push(props.name);

  let variants;
  let product = { rxcui: props.rxcui, name: props.name, tty: props.tty };
  if (PRODUCT_TTYS.includes(props.tty)) {
    const forms = (rel.SBDF || []).concat(rel.SCDF || []).map((f) => parseFormName(f.name, doseForms));
    const ings = forms.length ? forms[0].ingredients : ingredientConcepts.map((c) => c.name);
    variants = (doseForms.length ? doseForms : [null]).map((df) => ({
      doseForm: df, route: routeOfDoseForm(df), release: releaseOf(props.name), ingredients: ings, productName: props.name
    }));
  } else {
    const formList = props.tty === "BN" ? (rel.SBDF || []) : (rel.SCDF || []);
    let ownIngredients = null;
    if (props.tty === "IN") ownIngredients = [props.name];
    else if (props.tty === "MIN") ownIngredients = props.name.split(/\s+\/\s+/);
    else if (props.tty !== "BN" && ingredientConcepts.length) ownIngredients = ingredientConcepts.map((c) => c.name);
    variants = formList.map((f) => {
      const p = parseFormName(f.name, doseForms);
      return { doseForm: p.doseForm, route: routeOfDoseForm(p.doseForm), release: p.release, ingredients: p.ingredients, formName: f.name };
    }).filter((v) => !ownIngredients || sameSet(v.ingredients, ownIngredients));
    if (!variants.length) {
      variants = [{ doseForm: null, route: null, release: null, ingredients: ownIngredients || ingredientConcepts.map((c) => c.name) }];
    }
    // Pick a single product concept when the entered strength identifies one.
    const tokens = strengthTokens(parsed || {});
    if (tokens.length) {
      const pool = props.tty === "BN" ? (rel.SBD || []) : (rel.SCD || []);
      const hits = pool.filter((c) => tokens.every((t) => nameHasStrength(c.name, t)) &&
        (!parsed.route || routeOfDoseForm(c.name) === parsed.route || (parsed.route === "subcutaneous" && routeOfDoseForm(c.name) === "injection")) &&
        (!ownIngredients || variants.some((v) => c.name.toLowerCase().includes(v.ingredients[0].toLowerCase()))));
      if (hits.length === 1) {
        product = { rxcui: hits[0].rxcui, name: hits[0].name, tty: hits[0].tty || (props.tty === "BN" ? "SBD" : "SCD") };
        const productName = product.name.replace(/\s*\[.+?\]\s*$/, "").toLowerCase();
        const narrowed = variants.filter((v) => v.doseForm && productName.endsWith(v.doseForm.toLowerCase()) &&
          (v.release || null) === releaseOf(product.name));
        if (narrowed.length) variants = narrowed.map((v) => ({ ...v, productName: product.name }));
      }
    }
  }

  // Ingredients actually in this concept's variants (a brand can span several products).
  const variantIngredients = Array.from(new Set(variants.flatMap((v) => v.ingredients.map((x) => x.toLowerCase()))));
  const allIngredients = ingredientConcepts.concat(preciseConcepts, multiConcepts);
  const ingredients = variantIngredients.map((name) => {
    const hit = allIngredients.find((c) => c.name.toLowerCase() === name);
    return hit || { rxcui: null, name, tty: "IN" };
  });

  // The brand of this concept itself, not every brand that shares an ingredient.
  const ownBrand = props.tty === "BN" ? props.name : (/\[(.+?)\]\s*$/.exec(product.name) || [])[1] || null;

  return {
    ownBrand,
    productRxcui: product.rxcui,
    productName: product.name,
    productTty: product.tty,
    conceptRxcui: props.rxcui,
    conceptTty: props.tty,
    ingredients,
    ingredientRxcuis: ingredients.map((i) => i.rxcui).filter(Boolean),
    preciseIngredients: preciseConcepts,
    multipleIngredient: multiConcepts[0] || null,
    genericNames: ingredients.map((i) => i.name),
    brandNames,
    doseForms,
    variants
  };
}

// Narrows variants to those consistent with the entered route and release.
export function filterVariants(variants, parsed) {
  let out = variants;
  if (parsed && parsed.route) {
    const want = parsed.route === "subcutaneous" || parsed.route === "intramuscular" || parsed.route === "intravenous" ? "injection" : parsed.route;
    const f = out.filter((v) => !v.route || v.route === want);
    if (f.length) out = f;
  }
  if (parsed && parsed.release && parsed.release !== "orally disintegrating") {
    const f = out.filter((v) => (v.release || "immediate release") === parsed.release);
    if (f.length) out = f;
  }
  return out;
}
