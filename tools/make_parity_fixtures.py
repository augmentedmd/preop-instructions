"""Writes tests/fixtures/regex-parity.json from the Python reference matcher.

The JavaScript regex matcher must give the same rule IDs, status, and
warnings for every string. Run after editing the rules library:

    python3 tools/make_parity_fixtures.py
    node --test tests/
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "rules"))
from preoperative_medication_matcher import MedicationMatcher  # noqa: E402

EXTRA = [
    "ELIQUIS® 5 mg BID", "Coumadin 2.5 mg", "Synjardy XR 10/1000", "Steglujan", "losartan potassium 50 mg",
    "Hyzaar", "Ziac", "Humalog Mix 75/25", "Humulin R 500 units/mL U-500", "Lantus SoloStar", "NovoLog 70/30",
    "Ozempic™", "Wegovy oral", "Rybelsus", "semaglutide", "Bydureon BCise", "Byetta", "Soliqua 100/33",
    "Xultophy", "Aggrenox", "Bayer Aspirin 81 mg", "Excedrin Migraine", "Sudafed PE", "docusate calcium",
    "Qsymia", "Contrave", "Vivitrol", "fish oil", "Vascepa", "St. John's wort", "CoQ10", "NPH insulin",
    "insulin lispro via pump", "SGLT-2 inhibitor", "Tylenol PM", "metoprolol", "apixabanlike", "notaspirin",
    "Exforge HCT", "aspirin/dipyridamole", "Humira", "Rinvoq", "Keytruda", "Lovenox", "Humulin", "Voltaren gel",
    "not taking Eliquis", "Revatio", "aspirin 81 mg", "Tylenol #3", "Percodan", "lisinopril-HCTZ 20/12.5",
    "Jardiance 10 mg daily", "metformin ER 500 mg twice daily", "Eliquis 5 mg twice a day",
    "Xarelto 20 mg with dinner", "Plavix 75", "Brilinta 90 mg BID", "insulin glargine 30 units at bedtime",
    "Mounjaro 5 mg weekly", "Zepbound", "Trulicity 1.5 mg", "Victoza", "multivitamin daily", "vitamin D3 2000 IU",
    "ibuprofen 600 mg prn", "naproxen 500", "Celebrex", "prednisone 5 mg", "Boniva", "oxycodone 5 mg q6h prn",
    "phentermine", "Viagra", "Cialis 5 mg daily", "tamsulosin 0.4 mg", "atorvastatin 40 mg", "levothyroxine 88 mcg",
]


def strings(lib):
    out = []
    for r in lib["rules"]:
        out += [r["generic_name"]] + r["brand_names"] + r["other_aliases"]
    for c in lib["combination_products"]:
        out += c["brand_names"] + c["other_aliases"]
    out += EXTRA
    seen, unique = set(), []
    for s in out:
        if s not in seen and s.strip() and ";" not in s and "\n" not in s:
            seen.add(s)
            unique.append(s)
    return unique


def main():
    matcher = MedicationMatcher(ROOT / "rules" / "preoperative_medication_rules.json")
    cases = []
    for s in strings(matcher.library):
        r = matcher.match(s)
        cases.append({
            "input": s,
            "status": r["status"],
            "rule_ids": sorted(m["rule_id"] for m in r["matches"]),
            "combination_ids": sorted(c["id"] for c in r["combination_products"]),
            "warnings": r["warnings"],
        })
    out = ROOT / "tests" / "fixtures" / "regex-parity.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"cases": cases}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {len(cases)} cases to {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
