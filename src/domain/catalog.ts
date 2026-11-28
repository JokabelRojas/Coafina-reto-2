import type { Dataset, Institution,CatalogRecord } from './types.ts';

export interface Filters { search:string;scope:string;type:string;info:string;theme?:string;source?:string;review?:string }
export const keyOf=(r:CatalogRecord):string=>r.qid||('id'in r?r.id:'');
export const nameOf = (r: CatalogRecord): string => r.labels.es || r.labels.en || keyOf(r);
export const isScientific = (r: CatalogRecord): boolean => r.scope_roots.length > 0;
export const isGeneric = (r: CatalogRecord): boolean => Boolean(r.qid) && !isScientific(r) && r.types.some(t => t.qid === 'Q33506');
export const fold = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
export const missingFields = (r: CatalogRecord): string[] => [
  !r.coordinates.length && 'coordenadas', !r.countries.length && 'país declarado',
  !r.territories.length && 'entidad territorial', !r.addresses.length && 'dirección',
  !r.labels.es && 'etiqueta en español', !r.labels.en && 'etiqueta en inglés',
  !r.descriptions.es && 'descripción en español', !r.descriptions.en && 'descripción en inglés',
].filter((v): v is string => typeof v === 'string');
export function filterRecords(records: CatalogRecord[], f: Filters): CatalogRecord[] {
  const query = fold(f.search.trim());
  return records.filter(r => {
    if (f.scope === 'science' && r.qid && !isScientific(r)) return false;
    if (f.scope === 'research' && (isScientific(r)||!r.qid)) return false;
    if (f.scope === 'external' && r.qid) return false;
    if(f.source==='wikidata'&&!r.qid)return false;
    if(f.source==='external'&&r.qid)return false;
    if(f.review==='pending'&&r.qid)return false;
    if (f.type && !r.types.some(t => t.qid === f.type)) return false;
    const topics=themesOf(r);
    if(f.theme&&!topics.includes(f.theme))return false;
    if (query && !fold([nameOf(r),r.labels.es,r.labels.en,r.qid,...r.aliases.es,...r.aliases.en,...r.territories.map(t=>t.label),...topics,...topics.map(t=>themeLabels[t]),'external_theme'in r?[r.external_theme,r.external_city,r.external_province].join(' '):''].join(' ')).includes(query)) return false;
    if (f.info === 'no-coordinates' && r.coordinates.length) return false;
    if (f.info === 'no-description' && r.descriptions.es) return false;
    if (f.info === 'no-address' && r.addresses.length) return false;
    if (f.info === 'no-country' && r.countries.length) return false;
    if (f.info === 'generic' && !isGeneric(r)) return false;
    return true;
  }).sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'es'));
}
export const themeLabels:Record<string,string>={astronomy:'Astronomía',technology:'Física y tecnología',paleontology:'Paleontología',natural:'Historia natural',biodiversity:'Biodiversidad',medicine:'Medicina',environment:'Ciencias ambientales',other:'Otras ciencias',research:'Por investigar'};
export function themesOf(r:CatalogRecord):string[] {
  const classes=new Set(r.types.map(t=>t.qid));
  const text=fold('external_theme'in r?r.external_theme:r.types.map(t=>t.label).join(' '));
  const themes:string[]=[];
  if(classes.has('Q148319')||/planetario|astronom/.test(text))themes.push('astronomy');
  if(classes.has('Q65611482')||/paleont/.test(text))themes.push('paleontology');
  if(classes.has('Q1970365')||/historia natural/.test(text))themes.push('natural');
  if(/zoolog|biolog|botanic|biodiversidad/.test(text))themes.push('biodiversity');
  if(/medicin|medic[oa]|farmac/.test(text))themes.push('medicine');
  if(/tecnolog|fisic/.test(text))themes.push('technology');
  if(/ambient|ecolog/.test(text))themes.push('environment');
  if(!themes.length)themes.push(isScientific(r)?'other':'research');
  return themes;
}
export function distanceKm(a:{latitude:number;longitude:number},b:{latitude:number;longitude:number}):number {
  const rad=(v:number)=>v*Math.PI/180;const h=Math.sin(rad(b.latitude-a.latitude)/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(rad(b.longitude-a.longitude)/2)**2;
  return 6371*2*Math.asin(Math.min(1,Math.sqrt(h)));
}
export function inBounds(r:CatalogRecord,b:{south:number;west:number;north:number;east:number}):boolean {
  return r.coordinates.some(c=>c.latitude>=b.south&&c.latitude<=b.north&&(b.west<=b.east?c.longitude>=b.west&&c.longitude<=b.east:c.longitude>=b.west||c.longitude<=b.east));
}
export interface MapLayers {science:boolean;external:boolean;generic:boolean;verified:boolean;inventory:boolean;audit?:boolean}
export function applyLayers(records:CatalogRecord[],layers:MapLayers,verified:Set<string|null>=new Set()):CatalogRecord[]{
  return records.filter(r=>r.audit_status?layers.audit!==false:(!r.qid&&layers.external)||(Boolean(r.qid)&&((isScientific(r)&&layers.science)||(isGeneric(r)&&layers.generic)||(layers.verified&&verified.has(r.qid))||layers.inventory)));
}
export function areaRecords(records:CatalogRecord[],bounds:{south:number;west:number;north:number;east:number},active:boolean,table:boolean):CatalogRecord[]{
  return active&&!table?records.filter(r=>inBounds(r,bounds)):records;
}
export function parseDataset(value: unknown, countryQid: string): Dataset {
  const d = value as Dataset;
  if (!d || d.schema_version !== '1.0' || d.country_qid !== countryQid || d.source !== 'Wikidata' || !Array.isArray(d.records) || !Number.isFinite(Date.parse(d.generated_at))) throw Error('Formato o país de captura inválido.');
  const ids = new Set<string>();
  for (const r of d.records) {
    if (!/^Q[1-9]\d*$/.test(r.qid) || ids.has(r.qid)) throw Error('QID inválido o duplicado en la captura.');
    ids.add(r.qid);
    for (const field of ['types','countries','territories','addresses','websites','coordinates','scope_roots','operators','subjects','images','inception'] as const) {
      if (!Array.isArray(r[field])) throw Error(`Campo requerido inválido: ${field}`);
    }
    if (!r.labels || !r.descriptions || !Array.isArray(r.aliases?.es) || !Array.isArray(r.aliases?.en)) throw Error('Textos de la captura inválidos.');
    for (const c of r.coordinates) {
      if (!Number.isFinite(c.latitude) || !Number.isFinite(c.longitude) || Math.abs(c.latitude) > 90 || Math.abs(c.longitude) > 180) throw Error('Coordenadas inválidas.');
    }
  }
  if (d.counts?.total !== ids.size || !d.wdqs_links?.table || !d.wdqs_links?.map || !Array.isArray(d.type_counts)) throw Error('Metadatos de captura incompletos.');
  return d;
}
export function safeWebUrl(value: string): string | null {
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : null; } catch { return null; }
}
export function csvValue(value: unknown): string {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
