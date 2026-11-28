import type { ResearchWorkspace,ResearchProposal } from '../domain/research';
import { validateProposal } from '../domain/research';
import type { Institution } from '../domain/types';

export async function loadResearch(code:string):Promise<ResearchWorkspace|null> {
  if(code!=='ec'||!import.meta.env.DEV)return null;
  try {const response=await fetch('/research/ec.json');if(!response.ok)return null;const data=await response.json();if(data.schema_version!=='2.0'||data.country_qid!=='Q736'||!Array.isArray(data.records)||!Array.isArray(data.matches)||!Array.isArray(data.proposals))throw Error('Formato de investigación inválido');return data;}catch{return null;}
}
export async function loadSupplemental(code:string):Promise<Institution[]> {
  if(code!=='ec')return [];
  try {const response=await fetch(`${import.meta.env.BASE_URL}data/ec.supplemental.json`);if(!response.ok)return [];const data=await response.json();return Array.isArray(data.records)?data.records:[];}catch{return [];}
}
export async function loadValidation(code:string):Promise<{queries:Record<string,{status:string}>;queries_text:Record<string,string>;validated_at:string}|null>{
  try{const response=await fetch(`${import.meta.env.BASE_URL}data/deliverables-validation.json`,{signal:AbortSignal.timeout(5000)});if(!response.ok)return null;return (await response.json()).countries?.[code]||null;}catch{return null;}
}
const key='mapa-vivo-reviews-v2';
export function readLocalProposals(code='ec'):ResearchProposal[] {
  try {const values=JSON.parse(localStorage.getItem(key+'-'+code)||'[]');if(!Array.isArray(values))return [];return values.map(validateProposal);}catch{return [];}
}
export function saveLocalProposals(values:ResearchProposal[],code='ec'):void {
  values.forEach(validateProposal);localStorage.setItem(key+'-'+code,JSON.stringify(values));
}
export function mergeProposals(base:ResearchProposal[],code='ec'):ResearchProposal[] {
  const records=new Map(base.map(p=>[p.id,p]));readLocalProposals(code).forEach(p=>records.set(p.id,p));return [...records.values()];
}
