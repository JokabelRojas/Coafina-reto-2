"""Import and comparison tests. Workbook fixtures are synthetic, not public data."""
import json
from pathlib import Path
import tempfile
import unittest
from openpyxl import Workbook
from pipeline.importers import import_source
from pipeline.matching import candidate
from pipeline.research import ROOT,generate_proposals

CONFIG={"id":"TEST","family":"TEST-FAMILY","kind":"directory","source_date":"2019","sheet":"TEST ONLY","header_row":1,"fields":{"external_id":"ID","name":"Name","city":"City","province":"Province","classification":"Class","latitude":"Lat","longitude":"Lon"}}
WD={"qid":"Q999999999","labels":{"es":"Museo TEST ONLY","en":None},"aliases":{"es":[],"en":[]},"types":[{"qid":"Q33506","label":"museo"}],"countries":[{"qid":"Q736","label":"Ecuador"}],"territories":[],"websites":[],"addresses":[],"coordinates":[],"operators":[],"scope_roots":[]}

class ImportTests(unittest.TestCase):
    def test_excel_preserves_originals_rows_classifications_missing_and_duplicate_ids(self):
        with tempfile.TemporaryDirectory() as directory:
            p=Path(directory)/'fixture.xlsx'
            book=Workbook();sheet=book.active;sheet.title='TEST ONLY'
            sheet.append(['ID','Name','City','Province','Class','Lat','Lon'])
            sheet.append(['DEMO','Museo TEST ONLY','Quito','Pichincha','Original class',None,None])
            sheet.append(['DEMO','Museo TEST ONLY','Quito','Pichincha','Original class','invalid','0'])
            book.save(p);book.close()
            records,report=import_source(p,CONFIG,'Q736')
            self.assertEqual(len(records),2)
            self.assertEqual(len({r['id'] for r in records}),2)
            self.assertEqual(records[0]['original']['Class'],'Original class')
            self.assertEqual(records[1]['original']['Lat'],'invalid')
            self.assertEqual([r['provenance']['row'] for r in records],[2,3])
            self.assertTrue(all(not r['coordinates'] for r in records))
            self.assertEqual(len(report['possible_duplicates']),1)
    def test_csv_and_json_use_same_contract_and_do_not_fill_blanks(self):
        with tempfile.TemporaryDirectory() as directory:
            for suffix,content in [('csv','ID,Name,City\nTEST,"TEST, MUSEUM",\n'),('json',json.dumps([{'ID':'TEST','Name':'TEST, MUSEUM','City':None}]))]:
                p=Path(directory)/f'test.{suffix}';p.write_text(content,encoding='utf-8')
                records,_=import_source(p,{**CONFIG,'fields':{'external_id':'ID','name':'Name','city':'City'}},'Q736')
                self.assertEqual(records[0]['name'],'TEST, MUSEUM')
                self.assertFalse(records[0]['normalized']['city'])
    def test_unknown_mapped_column_fails_explicitly(self):
        with tempfile.TemporaryDirectory() as directory:
            p=Path(directory)/'test.json';p.write_text('[{"ID":"TEST","Name":"TEST ONLY"}]')
            with self.assertRaises(ValueError):import_source(p,CONFIG,'Q736')

class ComparisonTests(unittest.TestCase):
    def external(self,**kwargs):
        return {'id':'TEST:1','kind':'directory','country_qid':'Q736','name':'Museo TEST ONLY','aliases':[],'coordinates':[], 'normalized':{'city':'Quito'},**kwargs}
    def test_same_name_and_country_do_not_confirm_identity(self):
        m=candidate(self.external(),WD)
        self.assertIsNotNone(m);self.assertFalse(m['identity_confirmed']);self.assertEqual(m['status'],'needs-evidence')
    def test_country_conflict_is_visible_and_blocks_proposal(self):
        external=self.external(kind='operational-selection')
        foreign={**WD,'countries':[{'qid':'Q414','label':'Argentina'}]}
        match=candidate(external,foreign)
        self.assertTrue(any(c['field']=='country' for c in match['contradictions']))
        match['rank']=1
        self.assertEqual(generate_proposals([external],[match],{foreign['qid']:foreign}),[])
    def test_museum_unit_is_not_merged_with_whole_institute(self):
        m=candidate(self.external(kind='operational-selection',normalized={'evidence':'Se incluye el museo, no todo el instituto.'}),WD)
        self.assertTrue(any(c['field']=='institutional-scope' for c in m['contradictions']))
    def test_a_second_signal_only_makes_a_probable_match(self):
        m=candidate(self.external(),{**WD,'territories':[{'qid':'Q2900','label':'Quito'}]})
        self.assertEqual(m['status'],'probable-match');self.assertFalse(m['identity_confirmed'])

@unittest.skipUnless((ROOT/'data/research/ec.full.json').exists(),'Private local research not imported')
class RealResearchTests(unittest.TestCase):
    def test_actual_source_counts_and_original_columns_preserved(self):
        d=json.loads((ROOT/'data/research/ec.full.json').read_text(encoding='utf-8'))
        self.assertEqual({r['source_id']:r['records'] for r in d['reports']},{'national-2019':175,'rmi-ecuador':148,'previous-comparison':175,'science-selection':12})
        self.assertEqual(len(d['records']),510)
        self.assertEqual(len({r['id'] for r in d['records']}),510)
        self.assertEqual(len(next(r for r in d['records'] if r['source_id']=='national-2019')['original']),29)
        self.assertEqual(len(next(r for r in d['records'] if r['source_id']=='rmi-ecuador')['original']),42)
        app=json.loads((ROOT/'data/research/ec.app.json').read_text(encoding='utf-8'))
        self.assertTrue(all('original' not in r for r in app['records']))
    def test_no_automatic_verifications_and_no_class_as_institution_proposals(self):
        d=json.loads((ROOT/'data/research/ec.full.json').read_text(encoding='utf-8'))
        self.assertTrue(d['proposals'])
        self.assertTrue(all(p['status']=='automatic-candidate' and not p['identity_confirmed'] and not p['review_history'] for p in d['proposals']))
        self.assertTrue(all(p['qid']!='Q65611482' for p in d['proposals']))
        self.assertTrue(all(p['external_id'] not in ('science-selection:EC003','science-selection:EC139','science-selection:EC150','science-selection:EC151') for p in d['proposals']))
    def test_private_content_not_copied_to_public_or_dist(self):
        for root in (ROOT/'public',ROOT/'dist'):
            self.assertFalse(list(root.rglob('*.xlsx')))
            self.assertFalse(list(root.rglob('ec.full.json')))
            self.assertFalse(list(root.rglob('ec.app.json')))
            self.assertFalse(list(root.rglob('*.pdf')))


if __name__=='__main__':unittest.main()
