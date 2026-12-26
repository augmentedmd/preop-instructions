"""Reference matcher for preoperative_medication_rules.json (Python 3.9+).
This is a recognition aid, not a prescribing engine. One active product per record.
No external dependencies. See README for integration and validation requirements.
"""
import argparse
import json
import re
import unicodedata
from pathlib import Path

DEFAULT_RULES = Path(__file__).with_name('preoperative_medication_rules.json')


def normalize(value):
    value = unicodedata.normalize('NFKC', str(value).replace('®', '').replace('™', '')).casefold()
    value = re.sub(r'[\u2010-\u2015\u2212]', '-', value)
    return re.sub(r'\s+', ' ', value).strip()


class MedicationMatcher:
    def __init__(self, path=DEFAULT_RULES):
        self.library = json.loads(Path(path).read_text(encoding='utf-8'))
        self.rules = {r['id']: r for r in self.library['rules']}
        self.compiled = [(r, re.compile(r['regex'])) for r in self.rules.values()]
        self.combos = [(c, re.compile(c['regex'])) for c in self.library['combination_products']]

    @staticmethod
    def _hits(compiled, text):
        return [(r, m.start(), m.end(), m.group()) for r, p in compiled for m in p.finditer(text)]

    @staticmethod
    def _contained(hit, others):
        r, a, b, _ = hit
        return any(x['id'] != r['id'] and c <= a and b <= d and (c < a or b < d)
                   for x, c, d, _ in others)

    def match(self, medication, *, dose_mg=None, route=None, frequency=None, indication=None):
        """Return recognition, not a clinical order. Optional fields must be verified structured data.
        dose_mg is the actual aspirin dose, not a tablet strength inferred from arbitrary text.
        """
        if not isinstance(medication, str) or not medication.strip():
            raise ValueError('Provide one nonempty medication product string.')
        if len(medication) > 1000 or '\n' in medication or ';' in medication:
            raise ValueError('Provide one product per record, not a medication list or narrative.')
        text = normalize(medication)
        combo_hits = self._hits(self.combos, text)
        combo_hits = [h for h in combo_hits if not self._contained(h, combo_hits)]
        hits = self._hits(self.compiled, text)
        # Longest name at the same span wins (e.g. losartan potassium, not potassium).
        hits = [h for h in hits if not self._contained(h, hits)]
        # Drop ambiguous brand-family hits when a longer explicit product is recognized.
        combo_hits = [h for h in combo_hits if not (not h[0]['component_rule_ids'] and
                       any(a <= h[1] and h[2] <= b and (a < h[1] or h[2] < b) for _,a,b,_ in hits))]
        matches = {r['id']: {'rule_id': r['id'], 'matched_text': [m], 'via_combination': []} for r,_,_,m in hits}
        combinations = {}
        for c,_,_,m in combo_hits:
            combinations[c['id']] = {**c, 'matched_text': m}
            for rid in c['component_rule_ids']:
                entry = matches.setdefault(rid, {'rule_id':rid,'matched_text':[],'via_combination':[]})
                if c['id'] not in entry['via_combination']: entry['via_combination'].append(c['id'])
        # Catch regular insulin U-500 when the concentration is separated from its name.
        if 'insulin_regular' in matches and re.search(r'(?<![a-z0-9])u[ -]?500(?![a-z0-9])',text):
            matches['insulin_u500'] = {'rule_id':'insulin_u500','matched_text':['u-500'],'via_combination':[]}
        # Precedence is only valid for one product record.
        for rid, suppressed in self.library['precedence'].items():
            if rid in matches:
                for other in suppressed: matches.pop(other,None)
        for rid in list(matches):
            r=self.rules[rid]
            if r.get('fallback_only'):
                cat=r['category']
                if any(not self.rules[x].get('fallback_only') and (self.rules[x]['category']==cat or
                       (rid=='unknown_insulin' and self.rules[x]['category'].startswith('insulin'))) for x in matches if x!=rid):
                    matches.pop(rid,None)
        if any(self.rules[x]['category'].startswith('insulin') for x in matches) and re.search(r'\bpump\b',text):
            matches.setdefault('insulin_pump',{'rule_id':'insulin_pump','matched_text':['pump'],'via_combination':[]})
        # Guard against negated, historical, or narrative-like records.
        warnings=[]
        if re.search(r'\b(?:not taking|no longer|discontinued|stopped|allergic to|allergy to|denies|previously|history of)\b',text):
            warnings.append('Possible inactive/negated medication mention; reconcile active status.')
        if matches and re.search(self.library['essential_component_review_regex'],text):
            warnings.append('Possible essential continuation medication in same record; reconcile combination or separate products before holding.')
        if len(combinations)>1:
            warnings.append('Multiple combination products detected; confirm this is a single product record.')
        results=[]
        for rid,m in matches.items():
            r=self.rules[rid]
            entry={**m, **{k:v for k,v in r.items() if k not in ('regex','other_aliases','brand_names','id')}}
            # Do not infer dose from the string: tablet strength and actual dose can differ.
            if rid=='aspirin' and not m['via_combination'] and dose_mg is not None:
                if dose_mg==81:
                    entry['conditional_resolution']={'action':'continue','requires_review':False}
                elif dose_mg==325:
                    entry['conditional_resolution']={'action':'dose_adjust','target_dose_mg':81,'days_before_surgery':7,'requires_review':False}
                else:
                    entry['conditional_resolution']={'action':'review','requires_review':True}
            if rid=='enoxaparin':
                f=normalize(frequency or ''); i=normalize(indication or '')
                if i in ('therapeutic','treatment','therapeutic anticoagulation'):
                    if f in ('daily','once daily','qd','q24h','once a day'):
                        entry['conditional_resolution']={'action':'dose_adjust','dose_percent':50,'timing':'morning_day_before_surgery','no_subsequent_preop_doses':True,'requires_review':False}
                    elif f in ('bid','twice daily','q12h','twice a day'):
                        entry['conditional_resolution']={'action':'hold','timing':'evening_dose_day_before_surgery','no_subsequent_preop_doses':True,'requires_review':False}
            if rid=='ibandronate' and route:
                rt=normalize(route)
                if rt in ('po','oral','by mouth'):
                    entry['conditional_resolution']={'action':'hold','timing':'morning_of_surgery','requires_review':False}
                elif rt in ('iv','intravenous','injection'):
                    entry['conditional_resolution']={'action':'continue','requires_review':False}
            if r.get('route_review'):
                warnings.append(f'{rid}: confirm route/formulation; do not apply systemic hold to topical or ophthalmic product automatically.')
            if r['source']=='proposed_supplemental':
                entry['policy_validation_required']=True
            results.append(entry)
        # A fixed-dose combination must not be automatically stopped if a component requires review.
        review=bool(warnings) or any(c['requires_review'] for c in combinations.values()) or any(
            r.get('conditional_resolution',{}).get('requires_review',r['requires_review']) for r in results)
        if not results and not combinations:
            status='NO_MATCH'
        elif review:
            status='REVIEW_REQUIRED'
        elif any(r.get('policy_validation_required') for r in results):
            status='MATCHED_DRAFT_RULE'
        else:
            status='MATCHED_RULE'
        return {'input':medication,'normalized_input':text,'status':status,
                'clinical_validation_required':True,'warnings':list(dict.fromkeys(warnings)),
                'matches':results,'combination_products':[{k:v for k,v in c.items() if k!='regex'} for c in combinations.values()],
                'no_match_message':self.library['matching_contract']['no_match'] if status=='NO_MATCH' else None}


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('medications',nargs='+',help='One quoted product per argument')
    p.add_argument('--rules',type=Path,default=DEFAULT_RULES)
    p.add_argument('--dose-mg',type=float,help='Verified actual dose (aspirin); one product only')
    p.add_argument('--route');p.add_argument('--frequency');p.add_argument('--indication')
    a=p.parse_args()
    if len(a.medications)>1 and any(x is not None for x in (a.dose_mg,a.route,a.frequency,a.indication)):
        p.error('Structured attributes apply to one product only.')
    matcher=MedicationMatcher(a.rules)
    print(json.dumps([matcher.match(m,dose_mg=a.dose_mg,route=a.route,frequency=a.frequency,indication=a.indication) for m in a.medications],ensure_ascii=False,indent=2))
