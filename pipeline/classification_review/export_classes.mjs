import { readFileSync, writeFileSync } from 'node:fs';
const R=process.cwd()+'/';
const { classify, index } = await import(R+'src/domain/taxonomy.ts');
const t=JSON.parse(readFileSync(R+'config/taxonomy.json','utf8'));const ix=index(t);
const data=JSON.parse(readFileSync(R+'public/data/classification.json','utf8'));
const out={};
for(const c of ['ec','pe','ve']){
  const d=JSON.parse(readFileSync(R+`public/data/${c}.json`,'utf8'));
  const recs=[...d.records,...(data.outside_records[c]||[])];
  for(const o of data.omissions.filter(o=>o.country===c)) recs.push({id:'audit-'+o.id,qid:null,labels:{es:o.name,en:null},descriptions:{es:null,en:null},aliases:{es:[],en:[]},scope_roots:[],types:[],countries:[],territories:[],coordinates:[],external_theme:o.original_classification||'',external_source_id:o.id,audit_status:'possible-omission',mv_classification:{primary:o.primary_discipline,secondary:o.secondary_disciplines,multidisciplinary:o.multidisciplinary,evidence:[],proposed_class:o.proposed_wikidata_class}});
  for(const r of recs){const k=r.qid||r.id;const x=classify(r,t,ix,data);out[c+':'+k]={primaryBranch:x.primaryBranch,primaryDiscipline:x.primaryDiscipline,secondary:x.secondaryDisciplines,branches:x.branches,md:x.multidisciplinary,pl:x.institutionType==='PL',pending:x.pending,method:x.provenance.mapaVivo.method,audit:x.audit};}
}
writeFileSync('data/research/classification/mv_classes.json',JSON.stringify(out));
console.log(Object.keys(out).length);
