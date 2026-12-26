import re
import unittest
from preoperative_medication_matcher import MedicationMatcher, normalize

class TestMatcher(unittest.TestCase):
    @classmethod
    def setUpClass(cls): cls.m=MedicationMatcher()
    def ids(self,s,**kw): return {r['rule_id'] for r in self.m.match(s,**kw)['matches']}
    def test_alias_patterns(self):
        for r in self.m.library['rules']:
            for a in [r['generic_name']]+r['brand_names']+r['other_aliases']:
                with self.subTest(rule=r['id'],alias=a): self.assertIsNotNone(re.search(r['regex'],normalize(a)))
        for c in self.m.library['combination_products']:
            for a in c['brand_names']+c['other_aliases']:
                with self.subTest(combo=c['id'],alias=a): self.assertIsNotNone(re.search(c['regex'],normalize(a)))
    def test_examples(self):
        cases={
            'ELIQUIS® 5 mg BID':{'apixaban'},'Coumadin 2.5 mg':{'warfarin'},
            'Pradaxa':{'dabigatran'},'Plavix':{'clopidogrel'},'Brilinta':{'ticagrelor'},
            'Synjardy XR 10/1000':{'empagliflozin','metformin'},'Steglujan':{'ertugliflozin','sitagliptin'},
            'losartan potassium 50 mg':{'losartan'},'Hyzaar':{'losartan','hydrochlorothiazide'},
            'Ziac':{'hydrochlorothiazide'},'Humalog Mix 75/25':{'insulin_premixed'},
            'Humulin R 500 units/mL U-500':{'insulin_u500'},'Lantus SoloStar':{'insulin_glargine'},
            'NovoLog 70/30':{'insulin_premixed'},'Ozempic™':{'semaglutide_weekly'},
            'Wegovy oral':{'semaglutide_oral'},'Rybelsus':{'semaglutide_oral'},
            'semaglutide':{'semaglutide_unspecified'},'Bydureon BCise':{'exenatide_er'},'Byetta':{'exenatide_ir'},
            'Soliqua 100/33':{'insulin_glargine','lixisenatide'},'Xultophy':{'insulin_degludec','liraglutide'},
            'Aggrenox':{'aspirin','dipyridamole'},'Bayer Aspirin 81 mg':{'aspirin'},
            'Excedrin Migraine':{'aspirin'},'Sudafed PE':{'phenylephrine'},'docusate calcium':{'docusate'},
            'Qsymia':{'phentermine_topiramate'},'Contrave':{'bupropion_naltrexone'},
            'Vivitrol':{'naltrexone_depot'},'fish oil':{'fish_oil'},'Vascepa':{'icosapent'},
            'St. John\'s wort':{'st_johns_wort'},'CoQ10':{'coq10'},'NPH insulin':{'insulin_nph'},
            'insulin lispro via pump':{'insulin_lispro','insulin_pump'},'SGLT-2 inhibitor':{'unknown_sglt2'},
            'Tylenol PM':{'diphenhydramine'},'metoprolol':set(),'apixabanlike':set(),'notaspirin':set(),
            'Exforge HCT':{'valsartan','hydrochlorothiazide'},'aspirin/dipyridamole':{'aspirin','dipyridamole'},
            'Humira':{'adalimumab'},'Rinvoq':{'upadacitinib'},'Keytruda':{'pembrolizumab'},
            'Lovenox':{'enoxaparin'},'Humulin':{'unknown_insulin'},'Voltaren gel':{'diclofenac'}}
        for s,ids in cases.items():
            with self.subTest(s=s): self.assertEqual(self.ids(s),ids)
    def test_review(self):
        for s in ['Ziac','Soliqua','Xultophy','Aggrenox','not taking Eliquis','Voltaren gel','Exforge HCT','semaglutide','Bayer','Humulin','Revatio','Vivitrol','Lovenox','aspirin 81 mg']:
            with self.subTest(s=s): self.assertEqual(self.m.match(s)['status'],'REVIEW_REQUIRED')
    def test_aspirin(self):
        self.assertEqual(self.m.match('ASA',dose_mg=81)['matches'][0]['conditional_resolution']['action'],'continue')
        self.assertEqual(self.m.match('ASA',dose_mg=325)['matches'][0]['conditional_resolution']['target_dose_mg'],81)
        self.assertEqual(self.m.match('Aggrenox',dose_mg=81)['status'],'REVIEW_REQUIRED')
    def test_enoxaparin(self):
        r=self.m.match('Lovenox',frequency='daily',indication='therapeutic')['matches'][0]
        self.assertEqual(r['conditional_resolution']['dose_percent'],50)
        r=self.m.match('Lovenox',frequency='BID',indication='therapeutic')['matches'][0]
        self.assertEqual(r['conditional_resolution']['timing'],'evening_dose_day_before_surgery')
        self.assertEqual(self.m.match('Lovenox',frequency='daily',indication='prophylactic')['status'],'REVIEW_REQUIRED')
    def test_glp(self):
        for s,days,routine in [('Ozempic',8,30),('Rybelsus',8,14),('Victoza',3,14),('Byetta',4,7)]:
            r=self.m.match(s)['matches'][0]; self.assertEqual(r['hold_days'],days);self.assertEqual(r['hold_comparator'],'>');self.assertTrue(r['includes_procedure_day']);self.assertEqual(r['routine_fasting_after_cessation_days'],routine)
    def test_no_match(self):
        self.assertEqual(self.m.match('metoprolol')['status'],'NO_MATCH')
        self.assertTrue(self.m.match('unrecognized product')['clinical_validation_required'])
    def test_input(self):
        for s in ['', 'Eliquis; Ozempic','Eliquis\nOzempic']:
            with self.assertRaises(ValueError): self.m.match(s)

if __name__=='__main__':unittest.main()
