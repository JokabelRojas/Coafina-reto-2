import type { CatalogRecord, ExternalInstitution, Institution } from '../domain/types';
import type { ClassificationData, Evidence } from '../domain/taxonomy';

interface Omission {
  id: string; country: string; country_qid: string; name: string; province: string | null; city: string | null;
  original_classification: string | null; source: string; page: number | null; website: string | null;
  primary_discipline: string | null; secondary_disciplines: string[]; multidisciplinary: boolean;
  proposed_wikidata_class: string; status: string; identity_note: string;
}
export interface ClassificationFile extends ClassificationData {
  schema_version: '1.0'; generated_at: string; wdqs_run: string; taxonomy_note: string;
  outside_records: Record<string, Institution[]>; omissions: Omission[];
  observations: { country: string; qid: string; name: string; finding: string; action: string }[];
}

let cache: Promise<ClassificationFile | null> | null = null;
export function loadClassification(): Promise<ClassificationFile | null> {
  cache ??= fetch(`${import.meta.env.BASE_URL}data/classification.json`, { signal: AbortSignal.timeout(8000) })
    .then(r => (r.ok ? r.json() : null))
    .then(d => (d && d.schema_version === '1.0' && d.overrides && Array.isArray(d.omissions) ? d as ClassificationFile : null))
    .catch(() => null);
  return cache;
}

const webUrl = (value: string | null): string[] => (value ? [value.startsWith('http') ? value : `https://${value}`] : []);

/** Records found by the audit: Wikidata items outside the museum queries and external omissions without QID. */
export function auditRecords(file: ClassificationFile | null, code: string, countryQid: string): CatalogRecord[] {
  if (!file) return [];
  const outside = (file.outside_records[code] || []).map(r => ({ ...r }));
  const omissions: ExternalInstitution[] = file.omissions.filter(o => o.country === code).map(o => {
    const evidence: Evidence[] = [{ source: o.source, detail: `${o.page ? 'p. ' + o.page + ': ' : ''}tipología «${o.original_classification || 'sin tipología'}»` }];
    return {
      id: `audit-${o.id}`, qid: null, labels: { es: o.name, en: null }, descriptions: { es: null, en: null }, aliases: { es: [], en: [] },
      scope_roots: [], types: [], countries: [], territories: [], operators: [], subjects: [], addresses: [], websites: webUrl(o.website),
      images: [], inception: [], coordinates: [], claim_states: {}, revision_id: null, modified: null,
      review_status: 'pending-investigation', country_membership: 'external-source', selection_country_qid: countryQid,
      external_source_id: o.id, external_theme: o.original_classification || '', external_urls: [], external_city: o.city || '', external_province: o.province || '',
      audit_status: 'possible-omission', audit_note: `${o.identity_note} Clase sugerida para una ficha nueva: ${o.proposed_wikidata_class}. Fuente: ${o.source}${o.page ? ', p. ' + o.page : ''}.`,
      mv_classification: { primary: o.primary_discipline, secondary: o.secondary_disciplines, multidisciplinary: o.multidisciplinary, evidence, proposed_class: o.proposed_wikidata_class },
    };
  });
  return [...outside, ...omissions];
}
