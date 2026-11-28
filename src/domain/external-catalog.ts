import type { ExternalInstitution } from './types';
import type { ResearchWorkspace } from './research';
// A local projection. External IDs stay external; no fabricated Wikidata QID.
export function externalCatalog(workspace:ResearchWorkspace|null):ExternalInstitution[] {
  return (workspace?.records||[]).filter(r=>r.kind==='operational-selection').map(r=>({
    id:r.id,qid:null,labels:{es:r.name,en:null},descriptions:{es:typeof r.normalized.evidence==='string'?r.normalized.evidence:null,en:null},aliases:{es:r.aliases,en:[]},
    scope_roots:[],types:[],countries:[],territories:[],operators:[],subjects:[],
    addresses:r.normalized.address?[{text:String(r.normalized.address),language:'es'}]:[],
    websites:typeof r.normalized.website==='string'?r.normalized.website.split(/\s*\/\s*(?=www\.)|\s*\|\s*/).map(w=>w.startsWith('http')?w:`https://${w}`):[],
    images:[],inception:[],coordinates:r.coordinates.map(c=>({...c,globe:'http://www.wikidata.org/entity/Q2',precision:null})),claim_states:{},revision_id:null,modified:null,
    review_status:'pending-investigation',country_membership:'external-source',selection_country_qid:r.country_qid,
    external_source_id:r.source_id,external_theme:String(r.normalized.theme||''),external_urls:r.source_urls,external_city:String(r.normalized.city||''),external_province:String(r.normalized.province||''),consulted_facts:r.normalized.consulted_facts as ExternalInstitution['consulted_facts'],
  }));
}
