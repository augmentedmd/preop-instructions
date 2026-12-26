// Medication identification pipeline. Identification only: no clinical
// decisions are made here (see rules-engine.js).
//
// Order:
//   0. Clinician correction saved for this exact medication string.
//   1. Structured identifiers: RxCUI (validated) or NDC (resolved to RxCUI).
//   2. Normalization (normalize.js).
//   3. RxNorm name search: exact, then normalized names (search=2). Approximate
//      search only when those fail, and a candidate is accepted only if it is
//      consistent with the entered name, strength, and route.
//   4. Active ingredients and formulation from the RxNorm concept (ingredients.js).
//   5. Regex library on the original text, as fallback and as a cross-check.
// RxNorm and regex disagreeing is flagged for review, never silently resolved.

import { parseMedication, extractIdentifiers, ndcTo11, normalizeText } from "./normalize.js";
import { resolveIdentity, filterVariants, descriptorFor, routeOfDoseForm } from "./ingredients.js";
import { RxNormUnavailableError } from "./rxnorm-client.js";

// Bump when the cached identity record shape changes; older records are ignored.
export const IDENTITY_FORMAT = 3;

export const STATUS = {
  IDENTIFIED: "identified",               // identity known and one or more rules apply
  IDENTIFIED_NO_RULE: "identified_no_rule", // identity known (RxNorm or clinician), no rule
  REGEX_ONLY: "regex_only",               // rule recognized by name match; RxNorm did not confirm
  AMBIGUOUS: "ambiguous",                 // conflicting or ambiguous identification
  UNRECOGNIZED: "unrecognized"            // could not be identified
};

function similarity(a, b) {
  if (!a || !b) return 0;
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i].concat(Array(n).fill(0)));
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return 1 - d[m][n] / Math.max(m, n);
}

function tokens(s) { return normalizeText(s).split(/[^a-z0-9]+/).filter((t) => t.length >= 3); }

export class MedicationIdentifier {
  constructor({ client, cache, matcher, rxnormVersion = null, now = () => new Date() }) {
    this.client = client;
    this.cache = cache;
    this.matcher = matcher;
    this.rxnormVersion = rxnormVersion;
    this.now = now;
  }

  ruleIdsFor(text) {
    try { return this.matcher.match(text); } catch (e) { return null; }
  }

  // Rule IDs implied by each RxNorm dose-form variant of the identity.
  mapIdentity(identity, parsed) {
    const variants = filterVariants(identity.variants, parsed);
    const mapped = variants.map((v) => {
      const descriptor = descriptorFor(v);
      const r = this.ruleIdsFor(descriptor);
      return { ...v, descriptor, ruleIds: r ? r.matches.map((m) => m.rule_id).sort() : [] };
    });
    const sets = Array.from(new Set(mapped.map((v) => v.ruleIds.join(","))));
    const combos = new Map();
    const comboSources = mapped.map((v) => v.descriptor).concat(identity.ownBrand ? [identity.ownBrand] : []);
    for (const text of comboSources) {
      const r = this.ruleIdsFor(text);
      if (r) for (const c of r.combination_products) combos.set(c.id, c);
    }
    return { variants: mapped, formulationAmbiguous: sets.length > 1, ruleIds: sets.length === 1 ? (sets[0] ? sets[0].split(",") : []) : null, combinations: Array.from(combos.values()) };
  }

  async rxnormLookup(parsed, ids) {
    const notes = [];
    const tryResolve = async (rxcui, method) => {
      const identity = await resolveIdentity(this.client, rxcui, parsed);
      return identity ? { identity, method, notes } : null;
    };

    if (ids.rxcui) {
      const r = await tryResolve(ids.rxcui, "rxcui");
      if (r) return r;
      notes.push("RxCUI " + ids.rxcui + " is not a valid RxNorm concept.");
    }
    if (ids.ndc) {
      const ndc11 = ndcTo11(ids.ndc);
      const found = ndc11 ? await this.client.rxcuisByNdc(ndc11) : [];
      if (found.length) {
        const r = await tryResolve(found[0], "ndc");
        if (r) return r;
      }
      notes.push("NDC " + ids.ndc + " did not resolve to an active RxCUI.");
    }

    const names = [];
    const add = (n, method) => { if (n && !names.some((x) => x.name === n)) names.push({ name: n, method }); };
    add(ids.text.trim(), "rxnorm_name");
    add(parsed.searchName, "rxnorm_normalized");
    add(parsed.coreName, "rxnorm_normalized");
    for (const { name, method } of names) {
      const found = await this.client.rxcuisByName(name, 2);
      if (found.length === 1) return tryResolve(found[0], method);
      if (found.length > 1) {
        const identities = [];
        for (const id of found.slice(0, 4)) {
          const ident = await resolveIdentity(this.client, id, parsed);
          if (ident) identities.push(ident);
        }
        const keys = new Set(identities.map((i) => i.genericNames.slice().sort().join("+")));
        if (keys.size === 1) return { identity: identities[0], method, notes };
        return { ambiguous: identities, method, notes: notes.concat("RxNorm returned several different concepts for \"" + name + "\".") };
      }
    }
    return this.approximate(parsed, notes);
  }

  async approximate(parsed, notes) {
    const term = parsed.searchName || parsed.normalized;
    if (!term) return { notFound: true, notes };
    const candidates = await this.client.approximateTerm(term, 5);
    const seen = [];
    for (const c of candidates) if (c.rxcui && !seen.includes(c.rxcui)) seen.push(c.rxcui);
    const inputTokens = tokens(parsed.coreName || term);
    const consistent = [];
    for (const rxcui of seen.slice(0, 5)) {
      const props = await this.client.properties(rxcui);
      if (!props) continue;
      const candTokens = tokens(props.name);
      const exactToken = inputTokens.some((t) => candTokens.includes(t));
      const close = inputTokens.some((t) => candTokens.some((c) => similarity(t, c) >= 0.8));
      if (!exactToken && !close) continue;
      if (parsed.route) {
        const r = routeOfDoseForm(props.name);
        const want = ["subcutaneous", "intramuscular", "intravenous"].includes(parsed.route) ? "injection" : parsed.route;
        if (r && r !== want) continue;
      }
      if (parsed.strengths.length && ["SCD", "SBD"].includes(props.tty)) {
        const nums = parsed.strengths.flatMap((s) => s.value.split("/"));
        if (!nums.every((n) => new RegExp("(?<![0-9.])" + n.replace(".", "\\.") + "(?![0-9])").test(props.name))) continue;
      }
      const identity = await resolveIdentity(this.client, rxcui, parsed);
      if (identity) consistent.push({ identity, exactToken, candidateName: props.name });
    }
    if (!consistent.length) return { notFound: true, notes: notes.concat("No RxNorm match consistent with the entered name.") };
    const groups = new Map();
    for (const c of consistent) {
      const k = c.identity.genericNames.slice().sort().join("+");
      if (!groups.has(k)) groups.set(k, c);
    }
    if (groups.size > 1) {
      return { ambiguous: Array.from(groups.values()).map((g) => g.identity), method: "rxnorm_approximate", notes: notes.concat("Approximate RxNorm search found different medications.") };
    }
    const best = consistent[0];
    const out = { identity: best.identity, method: "rxnorm_approximate", notes: notes.concat("Approximate RxNorm match: \"" + best.candidateName + "\".") };
    if (!best.exactToken) out.needsConfirmation = "Spelling differs from the RxNorm match (\"" + best.candidateName + "\"). Confirm the medication.";
    return out;
  }

  cacheKey(parsed, ids) {
    if (ids.rxcui) return "rxcui:" + ids.rxcui + "|" + parsed.normalized;
    if (ids.ndc) return "ndc:" + (ndcTo11(ids.ndc) || ids.ndc) + "|" + parsed.normalized;
    return "name:" + parsed.normalized;
  }

  // record: { text, rxcui?, ndc? }. Returns an identification result.
  async identify(record, { offline = false } = {}) {
    const fromText = extractIdentifiers(record.text || "");
    const ids = { rxcui: record.rxcui || fromText.rxcui, ndc: record.ndc || fromText.ndc, text: fromText.text || record.text || "" };
    const parsed = parseMedication(ids.text);
    const correction = this.cache ? await this.cache.getCorrection(parsed.normalized) : null;
    if (correction && correction.kind === "rxcui") ids.rxcui = correction.rxcui;
    const key = this.cacheKey(parsed, ids);
    const regex = ids.text ? this.ruleIdsFor(ids.text) : null;
    const regexIds = regex ? regex.matches.map((m) => m.rule_id).sort() : [];
    const base = {
      key, original: record.text || "", normalized: parsed.normalized, parsed,
      structured: { rxcui: ids.rxcui, ndc: ids.ndc },
      regex: regex ? {
        status: regex.status, ruleIds: regexIds, warnings: regex.warnings, combinations: regex.combination_products,
        matchedText: Object.fromEntries(regex.matches.map((m) => [m.rule_id, m.matched_text]))
      } : null,
      reviewReasons: [], notes: []
    };

    if (correction && correction.kind !== "rxcui") return this.applyCorrection(base, correction);

    let lookup = null;
    let rxnormStatus = "not_checked";
    let cached = this.cache ? await this.cache.getIdentification(key) : null;
    if (cached && cached.record.format !== IDENTITY_FORMAT) cached = null;
    if (cached && !(cached.stale && !offline)) {
      lookup = cached.record.lookup;
      rxnormStatus = cached.record.rxnormStatus;
      base.notes.push("RxNorm result from local cache (" + cached.record.retrievedAt.slice(0, 10) + ").");
    } else if (!offline && this.client) {
      try {
        lookup = await this.rxnormLookup(parsed, ids);
        rxnormStatus = lookup.identity ? "ok" : lookup.ambiguous ? "ambiguous" : "not_found";
        if (this.cache) {
          await this.cache.putIdentification({
            key, format: IDENTITY_FORMAT, original: base.original, normalized: parsed.normalized, lookup, rxnormStatus,
            productRxcui: lookup.identity && lookup.identity.productRxcui,
            ingredientRxcuis: lookup.identity ? lookup.identity.ingredientRxcuis : [],
            genericNames: lookup.identity ? lookup.identity.genericNames : [],
            brandNames: lookup.identity ? lookup.identity.brandNames : [],
            doseForms: lookup.identity ? lookup.identity.doseForms : [],
            routes: lookup.identity ? Array.from(new Set(lookup.identity.variants.map((v) => v.route).filter(Boolean))) : [],
            method: lookup.method || null, matchStatus: rxnormStatus,
            confidence: lookup.identity ? (lookup.method === "rxnorm_approximate" ? "medium" : "high") : lookup.ambiguous ? "low" : "none",
            rxnormVersion: this.rxnormVersion
          });
        }
      } catch (e) {
        if (!(e instanceof RxNormUnavailableError)) throw e;
        rxnormStatus = "unavailable";
        if (cached) {
          lookup = cached.record.lookup;
          rxnormStatus = cached.record.rxnormStatus;
          base.notes.push("RxNorm is unavailable; using an older cached result.");
        } else {
          base.notes.push("RxNorm is unavailable; identified by name matching only.");
        }
      }
    } else {
      rxnormStatus = "unavailable";
      base.notes.push("RxNorm not used (offline); identified by name matching only.");
    }
    if (lookup && lookup.notes) base.notes.push(...lookup.notes);
    return this.reconcile(base, lookup, rxnormStatus, correction);
  }

  applyCorrection(base, c) {
    const out = { ...base, method: "manual", rxnormStatus: "corrected", correction: c, confidence: "clinician" };
    if (c.kind === "rule_ids") {
      return { ...out, status: STATUS.IDENTIFIED, ruleIds: c.ruleIds.slice(), genericNames: c.genericNames || [], brandNames: [], combinations: [] };
    }
    return { ...out, status: STATUS.IDENTIFIED_NO_RULE, ruleIds: [], genericNames: c.genericName ? [c.genericName] : [], brandNames: [], combinations: [] };
  }

  // True when the name-matched rules only make the RxNorm result more specific:
  // each RxNorm rule is kept or superseded per the library's precedence table,
  // and each extra name-matched rule is either such a refinement or names the
  // same ingredient or brand RxNorm returned ("fish oil" vs "fish oils").
  refines(rxIds, regexIds, ident, regex) {
    const prec = this.matcher.library.precedence || {};
    const supersedes = (r, id) => (prec[r] || []).includes(id);
    if (!rxIds.every((id) => regexIds.includes(id) || regexIds.some((r) => supersedes(r, id)))) return false;
    const names = ident.genericNames.concat(ident.brandNames).map((n) => normalizeText(n));
    const nameTokens = names.flatMap((n) => tokens(n));
    const sameName = (r) => ((regex && regex.matchedText[r]) || []).some((t) => {
      const n = normalizeText(t);
      if (names.includes(n)) return true;
      const tt = tokens(n);
      return tt.length > 0 && tt.every((tok) => nameTokens.some((x) => x === tok || x === tok + "s" || x + "s" === tok));
    });
    return regexIds.every((r) => rxIds.includes(r) || rxIds.some((id) => supersedes(r, id)) || sameName(r));
  }

  reconcile(base, lookup, rxnormStatus, correction) {
    const out = { ...base, rxnormStatus, rxnormVersion: this.rxnormVersion };
    const regexIds = base.regex ? base.regex.ruleIds : [];
    const meaningful = (ids) => ids.filter((id) => !this.matcher.rules.get(id).fallback_only);

    if (lookup && lookup.identity) {
      const ident = lookup.identity;
      const mapping = this.mapIdentity(ident, base.parsed);
      Object.assign(out, {
        method: correction ? "manual_rxcui" : lookup.method,
        productRxcui: ident.productRxcui, productName: ident.productName, productTty: ident.productTty,
        conceptRxcui: ident.conceptRxcui, conceptTty: ident.conceptTty, ownBrand: ident.ownBrand,
        ingredients: ident.ingredients, ingredientRxcuis: ident.ingredientRxcuis,
        genericNames: ident.genericNames, brandNames: ident.brandNames,
        variants: mapping.variants,
        formulation: {
          doseForms: Array.from(new Set(mapping.variants.map((v) => v.doseForm).filter(Boolean))),
          route: Array.from(new Set(mapping.variants.map((v) => v.route).filter(Boolean))).join(" or ") || null,
          release: Array.from(new Set(mapping.variants.map((v) => v.release).filter(Boolean))).join(" or ") || null
        },
        combinations: mapping.combinations.concat((base.regex && base.regex.combinations) || []).filter((c, i, a) => a.findIndex((x) => x.id === c.id) === i),
        confidence: lookup.method === "rxnorm_approximate" ? "medium" : "high"
      });
      if (lookup.needsConfirmation) out.reviewReasons.push(lookup.needsConfirmation);
      const forms = mapping.variants.map((v) => v.doseForm).filter(Boolean).join(", ");
      // The library's own brand mapping decides between formulations when it names exactly one of them.
      const named = meaningful(regexIds).join(",");
      const chosen = mapping.formulationAmbiguous && named ? mapping.variants.filter((v) => meaningful(v.ruleIds).join(",") === named) : [];
      if (chosen.length) {
        out.ruleIds = regexIds;
        out.status = STATUS.IDENTIFIED;
        out.formulation.doseForms = Array.from(new Set(chosen.map((v) => v.doseForm).filter(Boolean)));
        out.notes.push("RxNorm lists more than one formulation for this name (" + forms + "). The rules library maps the entered name to " +
          regexIds.map((id) => this.matcher.rules.get(id).generic_name).join(" / ") + ".");
        return out;
      }
      if (mapping.formulationAmbiguous) {
        out.status = STATUS.AMBIGUOUS;
        out.ruleIds = Array.from(new Set(mapping.variants.flatMap((v) => v.ruleIds)));
        out.reviewReasons.push("RxNorm lists more than one formulation for this product (" + forms + ") and they follow different rules. Confirm the formulation.");
        return out;
      }
      const rxIds = mapping.ruleIds;
      out.ruleIds = rxIds;
      const a = meaningful(rxIds).join(","), b = meaningful(regexIds).join(",");
      if (a !== b && meaningful(regexIds).length && this.refines(meaningful(rxIds), meaningful(regexIds), ident, base.regex)) {
        out.ruleIds = regexIds;
        out.status = STATUS.IDENTIFIED;
        out.notes.push("RxNorm confirms " + (ident.genericNames.join(" / ") || ident.productName) +
          "; the formulation-specific rule comes from the entered name (" + regexIds.join(", ") + ").");
        return out;
      }
      if (a !== b && meaningful(regexIds).length) {
        out.status = STATUS.AMBIGUOUS;
        out.conflict = { rxnorm: rxIds, regex: regexIds };
        out.reviewReasons.push("RxNorm (" + (ident.genericNames.join(" / ") || ident.productName) + ": " +
          (rxIds.length ? rxIds.join(", ") : "no rule") + ") and name matching (" + regexIds.join(", ") + ") disagree.");
        return out;
      }
      out.status = rxIds.length ? STATUS.IDENTIFIED : STATUS.IDENTIFIED_NO_RULE;
      return out;
    }

    if (lookup && lookup.ambiguous) {
      // Several RxNorm concepts that all lead to the same rules as the name match are not ambiguous for this purpose.
      const mappings = lookup.ambiguous.map((i) => ({ identity: i, mapping: this.mapIdentity(i, base.parsed) }));
      const sets = new Set(mappings.map((m) => m.mapping.formulationAmbiguous ? "?" : meaningful(m.mapping.ruleIds || []).join(",")));
      const only = sets.size === 1 ? Array.from(sets)[0] : null;
      if (only && only !== "?" && only === meaningful(regexIds).join(",")) {
        const ident = mappings[0].identity;
        out.notes.push("RxNorm returned several concepts (" + lookup.ambiguous.map((i) => i.productName).join("; ") + "); all lead to the same rule.");
        return {
          ...out, method: lookup.method, status: STATUS.IDENTIFIED, ruleIds: regexIds, confidence: "medium",
          productRxcui: ident.productRxcui, productName: ident.productName, productTty: ident.productTty,
          conceptRxcui: ident.conceptRxcui, conceptTty: ident.conceptTty, ownBrand: null,
          ingredients: ident.ingredients, ingredientRxcuis: ident.ingredientRxcuis, genericNames: ident.genericNames, brandNames: ident.brandNames,
          variants: mappings[0].mapping.variants, combinations: (base.regex && base.regex.combinations) || []
        };
      }
      return {
        ...out, method: lookup.method, status: STATUS.AMBIGUOUS, ruleIds: regexIds, confidence: "low",
        candidates: lookup.ambiguous.map((i) => ({ rxcui: i.productRxcui, name: i.productName, ingredients: i.genericNames })),
        genericNames: [], brandNames: [], combinations: (base.regex && base.regex.combinations) || [],
        reviewReasons: out.reviewReasons.concat("RxNorm found more than one possible medication. Choose the correct one.")
      };
    }

    // No RxNorm identity: regex fallback.
    if (regexIds.length) {
      const reasons = out.reviewReasons.slice();
      const onlyFallback = !meaningful(regexIds).length;
      if (onlyFallback) reasons.push("Only a drug class was recognized. Identify the specific medication.");
      return {
        ...out, method: "regex", status: onlyFallback ? STATUS.AMBIGUOUS : STATUS.REGEX_ONLY, ruleIds: regexIds,
        confidence: "fallback", genericNames: regexIds.map((id) => this.matcher.rules.get(id).generic_name), brandNames: [],
        combinations: (base.regex && base.regex.combinations) || [], reviewReasons: reasons
      };
    }
    return {
      ...out, method: "none", status: STATUS.UNRECOGNIZED, ruleIds: [], confidence: "none", genericNames: [], brandNames: [], combinations: [],
      reviewReasons: out.reviewReasons.concat(rxnormStatus === "unavailable"
        ? "Not recognized by name matching, and RxNorm could not be reached. Identify the medication."
        : "Not found in RxNorm or the rules library. Identify the medication.")
    };
  }
}
