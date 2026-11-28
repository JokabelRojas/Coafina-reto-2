import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { csvValue, filterRecords, parseDataset, safeWebUrl } from '../src/domain/catalog.ts';
import type { Dataset, Institution } from '../src/domain/types.ts';

// Explicit synthetic fixture, restricted to tests, never exported to public/data.
const example: Institution = {
  qid:'Q999999999', labels:{es:'DEMOSTRACIÓN: Museo de Ciencia',en:null},descriptions:{es:null,en:null},aliases:{es:['Demostración'],en:[]},
  scope_roots:['Q588140'],types:[{qid:'Q588140',label:'museo de ciencias'}],countries:[],territories:[],addresses:[],websites:[],coordinates:[],operators:[],subjects:[],images:[],inception:[],claim_states:{},revision_id:null,modified:null,review_status:'unreviewed',country_membership:'territorial-query',selection_country_qid:'Q736',
};
test('science filter preserves institutions without coordinates',()=>{
  assert.equal(filterRecords([example],{search:'',scope:'science',type:'',info:'no-coordinates'}).length,1);
});
test('search supports accents, aliases and QID',()=>{
  for (const search of ['demostracion','Q999999999','ciencia']) assert.equal(filterRecords([example],{search,scope:'science',type:'',info:''}).length,1);
});
test('generic museum is research, not automatically scientific',()=>{
  const generic={...example, scope_roots:[],types:[{qid:'Q33506',label:'museo'}]};
  assert.equal(filterRecords([generic],{search:'',scope:'science',type:'',info:''}).length,0);
  assert.equal(filterRecords([generic],{search:'',scope:'research',type:'',info:'generic'}).length,1);
});
test('unsafe website schemes are rejected and CSV formulas escaped',()=>{
  assert.equal(safeWebUrl('javascript:alert(1)'),null);
  assert.equal(safeWebUrl('https://www.wikidata.org'), 'https://www.wikidata.org/');
  assert.equal(csvValue('=1+1'), '"\'=1+1"');
  assert.equal(csvValue('a"b'), '"a""b"');
});
test('real snapshots satisfy frontend contract and geographic totals',()=>{
  for (const [code,qid] of [['ec','Q736'],['ve','Q717'],['pe','Q419']]) {
    const d=parseDataset(JSON.parse(readFileSync(`public/data/${code}.json`,'utf8')),qid);
    assert.equal(d.records.filter(r=>r.coordinates.length).length,d.counts.with_coordinates);
    assert.equal(d.counts.with_coordinates+d.counts.without_coordinates,d.counts.total);
    assert.equal(d.records.filter(r=>r.scope_roots.length).length,d.counts.scientific);
  }
});
test('wrong country, duplicate QIDs and invalid coordinates fail explicitly',()=>{
  const d:Dataset={schema_version:'1.0',dataset_id:'TEST ONLY',generated_at:'2026-11-27T12:00:00Z',country_qid:'Q736',source:'Wikidata',license:'CC0-1.0',manifest_path:'test',records:[example],counts:{total:1,scientific:1,with_coordinates:0,without_coordinates:1,generic_candidates:0},wdqs_links:{table:'https://query.wikidata.org/',map:'https://query.wikidata.org/'},type_counts:[]};
  assert.throws(()=>parseDataset(d,'Q717'));
  assert.throws(()=>parseDataset({...d,records:[example,example]},'Q736'));
  assert.throws(()=>parseDataset({...d,records:[{...example,coordinates:[{latitude:200,longitude:0,precision:1,globe:'http://www.wikidata.org/entity/Q2'}]}]},'Q736'));
});
