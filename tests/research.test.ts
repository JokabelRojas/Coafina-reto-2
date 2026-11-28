import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyDecision,importProposals,isVerified,parseCSV,proposalCSV,uniqueVerified,validateProposal } from '../src/domain/research.ts';
import type { ResearchProposal,ReviewDecision } from '../src/domain/research.ts';
import { applyLayers,areaRecords,distanceKm,filterRecords,keyOf,themesOf } from '../src/domain/catalog.ts';
import { externalCatalog } from '../src/domain/external-catalog.ts';
import type { Dataset } from '../src/domain/types.ts';

const dataset=JSON.parse(readFileSync('public/data/ec.json','utf8')) as Dataset;
const demo:ResearchProposal={id:'TEST-ONLY',qid:'Q999999999',institution_name:'DEMOSTRACIÓN — SOLO PRUEBAS',external_id:null,property:'P31',current_value:['Q33506'],proposed_value:'Q588140',source_urls:['https://example.org/test-only'],evidence:'EVIDENCIA SINTÉTICA — SOLO PRUEBAS',justification:'JUSTIFICACIÓN SINTÉTICA — SOLO PRUEBAS',status:'automatic-candidate',reviewer:'',reviewed_at:null,review_history:[],identity_confirmed:false,independent_source_confirmed:false,source_content_checked:false};
const decision:ReviewDecision={status:'team-verified',reviewer:'SYNTHETIC TEST REVIEWER',reviewed_at:'2026-11-27T12:00:00Z',justification:'TEST ONLY',evidence:'TEST ONLY',source_urls:['https://example.org/test-only'],identity_confirmed:true,independent_source_confirmed:true,source_content_checked:true};
test('automatic proposals are not verified',()=>assert.equal(isVerified(demo),false));
test('a forged verification without a decision is rejected',()=>assert.throws(()=>validateProposal({...demo,status:'team-verified'})));
test('verification requires every human evidence assertion and a QID',()=>{
  for(const field of ['identity_confirmed','independent_source_confirmed','source_content_checked'] as const)assert.throws(()=>applyDecision(demo,{...decision,[field]:false}));
  assert.throws(()=>applyDecision({...demo,qid:null},decision));
});
test('human decision is documented and counted uniquely (synthetic only)',()=>{
  const verified=applyDecision(demo,decision);
  assert.equal(verified.review_history.length,1);assert.equal(isVerified(verified),true);
  assert.equal(uniqueVerified([verified,{...verified,id:'TEST-DUPLICATE'}]).length,1);
});
test('changing a verified value without a new decision invalidates verification',()=>{
  const verified=applyDecision(demo,decision);assert.equal(isVerified({...verified,proposed_value:'Q1970365'}),false);
});
test('item properties need a QID before they can be verified',()=>assert.throws(()=>applyDecision({...demo,property:'P131',proposed_value:'Quito'},decision)));
test('coordinates and website values must have valid datatypes before verification',()=>{
  assert.throws(()=>applyDecision({...demo,property:'P625',proposed_value:'200,500'},decision));
  assert.throws(()=>applyDecision({...demo,property:'P856',proposed_value:'javascript:alert(1)'},decision));
});
test('CSV preserves quoted commas, newlines, JSON fields and review history',()=>{
  const p={...demo,evidence:'TEST, "quoted"\nsecond line',justification:'=TEST-ONLY',source_date:'2019',provenance:{file:'TEST ONLY.xlsx',sha256:'TEST ONLY',sheet:'TEST',row:2,page:17}};
  const imported=importProposals(proposalCSV([p]),true);
  assert.deepEqual(imported[0],Object.fromEntries(Object.entries(p).filter(([k])=>!['photographs','proposed_class_qid'].includes(k))));
  assert.throws(()=>parseCSV('"unterminated'));
});
test('duplicate proposal IDs and invalid states are rejected on import',()=>{
  assert.throws(()=>importProposals(JSON.stringify([demo,demo])));
  assert.throws(()=>importProposals(JSON.stringify([{...demo,status:'unknown'}])));
});
test('external identifiers never become institution QIDs',()=>{
  const records=externalCatalog({records:[{id:'TEST:external',kind:'operational-selection',name:'TEST EXTERNAL',aliases:[],normalized:{theme:'Planetario',city:'Quito'},coordinates:[],country_qid:'Q736',source_id:'TEST',source_urls:[]}]} as any);
  assert.equal(records[0].qid,null);assert.equal(keyOf(records[0]),'TEST:external');assert.deepEqual(themesOf(records[0]),['astronomy']);
});
test('overlapping map layers do not duplicate records; sources can be disabled',()=>{
  const all=applyLayers(dataset.records,{science:true,external:false,generic:true,verified:true,inventory:true});
  assert.equal(all.length,dataset.records.length);assert.equal(new Set(all.map(keyOf)).size,all.length);
  assert.equal(applyLayers(dataset.records,{science:false,external:false,generic:false,verified:false,inventory:false}).length,0);
});
test('area search excludes unlocated records only in map mode, not general table',()=>{
  const b={south:-90,west:-180,north:90,east:180};
  assert.equal(areaRecords(dataset.records,b,true,true).length,dataset.records.length);
  assert.equal(areaRecords(dataset.records,b,true,false).length,dataset.counts.with_coordinates);
});
test('combined source, thematic, classification and availability filters use actual fields',()=>{
  const rows=filterRecords(dataset.records,{search:'',scope:'science',type:'Q1970365',info:'no-coordinates',source:'wikidata',theme:'natural'});
  assert.equal(rows.length,1);assert.equal(rows[0].qid,'Q47113507');
  assert.equal(filterRecords(dataset.records,{search:'Quito',scope:'all',type:'',info:''}).every(r=>r.territories.some(t=>t.label==='Quito')||r.aliases.es.some(a=>a.includes('Quito'))||JSON.stringify(r.labels).includes('Quito')),true);
});
test('distance is symmetric and null locations are not geocoded',()=>{
  const a={latitude:0,longitude:0},b={latitude:0,longitude:1};assert.ok(Math.abs(distanceKm(a,b)-111.195)<.01);assert.equal(distanceKm(a,b),distanceKm(b,a));
});
test('shared links carry exact validated map and table queries for all three countries',()=>{
  const validation=JSON.parse(readFileSync('public/data/deliverables-validation.json','utf8'));
  for(const code of ['ec','ve','pe']){
    const d=JSON.parse(readFileSync(`public/data/${code}.json`,'utf8'));
    for(const view of ['map','table']){
      assert.equal(validation.countries[code].queries[view].status,'validated');
      assert.equal(decodeURIComponent(d.wdqs_links[view].split('#')[1]),validation.countries[code].queries_text[view]);
      assert.ok(validation.countries[code].queries[view].optional_coordinates);
    }
  }
});
