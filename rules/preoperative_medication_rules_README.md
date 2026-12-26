# Preoperative medication rule library

Version 1.0.0 | Draft, clinical validation required

## Files

- `preoperative_medication_rules.json`: standalone, machine-readable rules. Each rule has a stable ID, generic name, brand names, additional aliases, a regex, action, timing, provenance and review flag. Combination products and formulation precedence are separate arrays/maps.
- `preoperative_medication_matcher.py`: Python 3.9+ reference matcher, standard library only.
- `test_preoperative_medication_matcher.py`: automated alias, recognition, conditional logic, negative-match and safety-routing tests.

## Quick start

Keep the JSON and Python files in the same directory.

```python
from preoperative_medication_matcher import MedicationMatcher

matcher = MedicationMatcher()
result = matcher.match('Synjardy XR 10/1000 mg')
for rule in result['matches']:
    print(rule['rule_id'], rule['action'], rule.get('hold_days'))

# Use verified actual dose, not tablet strength extracted from arbitrary text.
result = matcher.match('Aspirin', dose_mg=325)
print(result['matches'][0]['conditional_resolution'])

result = matcher.match('Lovenox', frequency='BID', indication='therapeutic')
```

CLI:

```sh
python preoperative_medication_matcher.py 'Eliquis 5 mg BID' 'Ozempic' 'Synjardy XR'
python preoperative_medication_matcher.py 'ASA' --dose-mg 81
python -m unittest -v test_preoperative_medication_matcher.py
```

## Integration contract

Use one **active medication product** per input record, ideally with a verified generic name, brand, ingredients, dose, route, frequency, indication and product identifier. Do not run this matcher on arbitrary clinical notes, allergy lists or concatenated medication lists. A negation warning is a safeguard, not a validated NLP system.

The patterns are designed for normalized text: Unicode NFKC, casefold, remove trademark symbols, normalize dash characters, and collapse whitespace. The JSON uses Python `re` lookarounds; compatibility with other regex engines has not been tested. A consumer using JavaScript, .NET, SQL or another engine should port and test the normalization, matching and precedence logic. The JSON is valid UTF-8. The patterns are literal aliases with flexible separators and token boundaries, not unrestricted fuzzy spelling matches. This is intentional to reduce false positives. Some punctuation and brand suffix variants are included, but typographical errors may still fail to match.

Actions: `hold`, `dose_adjust`, `conditional`, `review`, `abstain`. `continue` may be returned as a conditional resolution, for example aspirin 81 mg. `hold_days`, `hold_hours` and `timing` are separate fields. Do not interpret `hold_days` as a universal elapsed-hour calculation. For GLP-1 agents, preserve the strict `>` comparator and the source's inclusion of the procedure day. Fasting fields preserve the source's thresholds; a clinician-approved calendar algorithm is needed before generating patient-facing dates and times.

Result statuses:

- `MATCHED_RULE`: one or more source/practice rules recognized, without an unresolved patient-specific review flag. This is not a clinical clearance or order.
- `MATCHED_DRAFT_RULE`: a proposed supplemental rule is present and requires institutional clinical validation.
- `REVIEW_REQUIRED`: formulation, indication, dose, route, combination, or other issue requires review before generating instructions.
- `NO_MATCH`: no rule recognized. This may be a routine continuation medication or an unrecognized hold medication. Verify identity and eligibility before applying the practice's default continuation rule.

A result may include multiple component rules. For example, Synjardy contains empagliflozin and metformin; the SGLT2 hold is more restrictive. Do not automatically choose the longest interval for every combination: Soliqua and Xultophy contain basal insulin, and Ziac contains a beta blocker. Such products require an individualized plan. The reference matcher returns component rules and review flags, not a final combined medication order.

## Clinical scope and provenance

This draft reflects the discussion: routine adult elective surgery, normal renal function, high procedural bleeding risk, no neuraxial anesthesia, and complex cardiovascular/thrombotic conditions outside the default protocol. The primary source is Mount Sinai Health System Policy 123 (uploaded 29-page PDF, last reviewed April 11, 2025, GLP-1 appendix April 2026). Source page numbers in the JSON refer to that PDF. Practice-selected deviations include aspirin dose reduction/continuation, a 14-day nonessential supplement hold, and simplified cardiovascular defaults. The extended GLP-1 hold approach is selected. Other drug classes use proposed supplemental rules from the discussion; these are explicitly tagged and not independently validated. Brand names, international aliases, formulation mappings and added review-only medications were curated for recognition and were not independently checked against a current official drug dictionary.

Do not infer normal renal function or routine eligibility from missing patient data. Verify renal function, indication, active medications, route, actual dose and frequency before generating instructions. Do not abruptly interrupt essential therapy. The reference matcher does not calculate postoperative resumption dates or determine whether surgery should proceed. The supplement list is not exhaustive; use a verified product-category field or pharmacist review for supplements not identified by name. A production implementation should use RxNorm/RxCUI or a maintained pharmacy drug database as the primary medication identity layer, with regex as a fallback. Validate all clinical rules, mappings, date calculations and patient-facing output with the clinical team before deployment.

## Testing

The included tests verify regex compilation and recognition of every listed alias, selected realistic product strings, combination handling, conditional aspirin/enoxaparin rules, GLP-1 thresholds, negative cases and review routing. They do not establish clinical correctness or comprehensive coverage of real-world medication lists.
