export interface SourceRecord {
  id:string; external_id:string|number|null; source_id:string; source_family:string;
  kind:'directory'|'derived-analysis'|'operational-selection'; country_qid:string;
  name:string; aliases:string[]; source_date:string|null; obtained_at:string; license:string;
  normalized:Record<string,unknown>; source_urls:string[];
  coordinates:{latitude:number;longitude:number}[];
  provenance:{file:string;sha256:string;sheet:string|null;row:number;page:string|number|null};
  review_status:string;
}
export interface Match {
  id:string; external_id:string; qid:string; score:number; name_score:number; rank:number;
  signals:{field:string;meaning?:string;score?:number;external?:unknown;wikidata?:unknown;distance_km?:number}[];
  contradictions:{field:string;meaning?:string;external?:unknown;wikidata?:unknown}[];
  status:string; identity_confirmed:boolean;
}
export const reviewStates = {
  'automatic-candidate':'Candidato automático',
  'pending-investigation':'Pendiente de investigación',
  'needs-evidence':'Necesita evidencia',
  'team-verified':'Verificado por el equipo',
  'rejected':'Rechazado',
  'ready-manual':'Preparado para edición manual',
  'edited-manual':'Editado y comprobado manualmente',
} as const;
export type ReviewState=keyof typeof reviewStates;
export interface ReviewDecision {status:ReviewState;reviewer:string;reviewed_at:string;justification:string;identity_confirmed:boolean;independent_source_confirmed:boolean;source_content_checked:boolean;source_urls:string[];evidence:string;proposed_value?:unknown}
export interface ResearchProposal {
  id:string; qid:string|null; institution_name:string; external_id:string|null;
  property:string; current_value:unknown; proposed_value:unknown; proposed_class_qid?:string|null;
  source_urls:string[]; evidence:string; justification:string; source_date?:string|null;
  source_family?:string;match_id?:string;
  status:ReviewState;reviewer:string;reviewed_at:string|null;review_history:ReviewDecision[];
  identity_confirmed:boolean; independent_source_confirmed:boolean; source_content_checked:boolean;
  provenance?:SourceRecord['provenance'];
  photographs?:{name:string;license:string;author:string;mime:string;data_url:string}[];
}
export interface ResearchWorkspace {
  schema_version:'2.0';generated_at:string;country_qid:string;privacy:'local-research-only';
  records:SourceRecord[];matches:Match[];unmatched:string[];proposals:ResearchProposal[];
  findings:{external_id:string;qid:string;property:string;kind:string;status:string;external_value?:unknown;wikidata_value?:unknown}[];
  reports:{source_id:string;file:string;records?:number;available?:boolean;possible_duplicates?:{record_ids:string[];status:string}[]}[];
}
export const isVerified=(p:ResearchProposal):boolean=>['team-verified','ready-manual','edited-manual'].includes(p.status) && validReview(p);
export function validReview(p:ResearchProposal):boolean {
  const last=p.review_history?.at(-1);
  if(p.proposed_value==null||(typeof p.proposed_value==='string'&&!p.proposed_value.trim()))return false;
  if(['P31','P131','P17'].includes(p.property)&&!/^Q[1-9]\d*$/.test(String(p.proposed_value)))return false;
  if(p.property==='P856'){try{if(!['https:','http:'].includes(new URL(String(p.proposed_value)).protocol))return false;}catch{return false;}}
  if(p.property==='P625'){
    const value=typeof p.proposed_value==='string'?p.proposed_value.split(/[,;]/).map(Number):p.proposed_value as {latitude:number;longitude:number};
    const pair=Array.isArray(value)?value:[value.latitude,value.longitude];
    if(pair.length!==2||!pair.every(Number.isFinite)||Math.abs(pair[0])>90||Math.abs(pair[1])>180)return false;
  }
  return Boolean(p.qid && /^Q[1-9]\d*$/.test(p.qid) && p.reviewer.trim() && p.reviewed_at && Number.isFinite(Date.parse(p.reviewed_at)) && p.evidence.trim() && p.justification.trim() && p.source_urls.some(s=>/^https?:\/\//.test(s)) && p.identity_confirmed && p.independent_source_confirmed && p.source_content_checked && last && last.status===p.status && last.reviewer===p.reviewer && last.reviewed_at===p.reviewed_at && last.identity_confirmed && last.independent_source_confirmed && last.source_content_checked && last.justification.trim() && last.evidence.trim() && JSON.stringify(last.proposed_value)===JSON.stringify(p.proposed_value) && last.source_urls.some(s=>/^https?:\/\//.test(s)));
}
export function validateProposal(p:unknown):ResearchProposal {
  const x=p as ResearchProposal;
  if (!x || typeof x.id!=='string' || !x.id || typeof x.institution_name!=='string' || !x.institution_name.trim() || !Object.hasOwn(reviewStates,x.status) || !Array.isArray(x.source_urls) || !x.source_urls.every(s=>typeof s==='string') || !Array.isArray(x.review_history) || typeof x.evidence!=='string' || typeof x.justification!=='string' || typeof x.reviewer!=='string' || (x.qid!==null && !/^Q[1-9]\d*$/.test(x.qid))) throw Error('Propuesta inválida: revisa identificador, QID, estado y campos de evidencia.');
  if (['team-verified','ready-manual','edited-manual'].includes(x.status) && !validReview(x)) throw Error('No se admite una verificación sin decisión humana documentada, identidad, evidencia y fuente independiente comprobadas.');
  if(x.photographs&&(!Array.isArray(x.photographs)||x.photographs.some(photo=>!['image/jpeg','image/png','image/webp'].includes(photo.mime)||!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo.data_url)||photo.data_url.length>7_000_000||!['CC BY 4.0','CC BY-SA 4.0','CC0 1.0'].includes(photo.license)||!photo.author.trim())))throw Error('Fotografía local con formato, tamaño, licencia o autoría inválidos.');
  return x;
}
export function applyDecision(p:ResearchProposal,d:ReviewDecision):ResearchProposal {
  if (!d.reviewer.trim() || !d.justification.trim() || !Number.isFinite(Date.parse(d.reviewed_at))) throw Error('Revisor, fecha y justificación son obligatorios.');
  const event={...d,proposed_value:d.proposed_value??p.proposed_value};
  return validateProposal({...p,...event,review_history:[...p.review_history,event]});
}
export function parseCSV(text:string):string[][] {
  const rows:string[][]=[];let row:string[]=[];let cell='';let quoted=false;
  text=text.replace(/^\uFEFF/,'');
  const firstLine=text.split(/\r?\n/,1)[0];const separator=firstLine.includes(';')&&!firstLine.includes(',')?';':',';
  for(let i=0;i<text.length;i++) {
    const c=text[i];
    if(c==='"'){if(quoted && text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
    else if(c===separator && !quoted){row.push(cell);cell='';}
    else if((c==='\n'||c==='\r') && !quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(Boolean))rows.push(row);row=[];cell='';}
    else cell+=c;
  }
  if(quoted)throw Error('CSV con comillas sin cerrar.');
  row.push(cell);if(row.some(Boolean))rows.push(row);return rows;
}
const fields=['id','qid','institution_name','external_id','property','current_value','proposed_value','source_urls','evidence','justification','status','reviewer','reviewed_at','identity_confirmed','independent_source_confirmed','source_content_checked','review_history','provenance','source_date','proposed_class_qid','source_family','match_id'] as const;
const structured=new Set(['current_value','proposed_value','source_urls','review_history','provenance','source_date','proposed_class_qid']);
export function proposalCSV(proposals:ResearchProposal[]):string {
  const cell=(v:unknown)=>`"${String(v??'').replaceAll('"','""')}"`;
  // Prefix formula-bearing scalar cells; importer removes only this protective prefix.
  const safe=(v:unknown)=>typeof v==='string'&&/^[=+\-@\t\r\n]/.test(v)?`'${v}`:v;
  return '\uFEFF'+[fields.join(','),...proposals.map(p=>fields.map(f=>cell(structured.has(f)?JSON.stringify(p[f]):safe(p[f]))).join(','))].join('\r\n');
}
export function importProposals(text:string,csv=false):ResearchProposal[] {
  let records:unknown[];
  if(csv){const [headers,...rows]=parseCSV(text);if(!headers)throw Error('CSV vacío.');records=rows.map(row=>{const record:Record<string,unknown>={};headers.forEach((h,i)=>{let v:unknown=row[i]??'';if(['provenance','source_date','proposed_class_qid','source_family','match_id'].includes(h)&&v==='')return;if(structured.has(h))v=JSON.parse(String(v)||'null');else if(['identity_confirmed','independent_source_confirmed','source_content_checked'].includes(h))v=v==='true';else if(['qid','external_id','reviewed_at'].includes(h)&&v==='')v=null;else if(typeof v==='string'&&/^'[=+\-@\t\r\n]/.test(v))v=v.slice(1);record[h]=v;});return record;});}
  else {const data=JSON.parse(text);records=Array.isArray(data)?data:data.proposals;}
  if(!Array.isArray(records))throw Error('Se esperaba una lista de propuestas.');
  const parsed=records.map(validateProposal);if(new Set(parsed.map(p=>p.id)).size!==parsed.length)throw Error('Identificadores de propuesta duplicados.');return parsed;
}
export function uniqueVerified(proposals:ResearchProposal[]):ResearchProposal[] {
  const seen=new Set<string>();return proposals.filter(p=>{const key=JSON.stringify([p.qid,p.property,p.proposed_value]);if(!isVerified(p)||seen.has(key))return false;seen.add(key);return true;});
}
