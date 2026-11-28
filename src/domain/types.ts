export interface EntityRef { qid: string; label: string }
export interface Coordinate { latitude: number; longitude: number; precision: number | null; globe: string }
export interface Institution {
  qid: string;
  labels: { es: string | null; en: string | null };
  descriptions: { es: string | null; en: string | null };
  aliases: { es: string[]; en: string[] };
  scope_roots: string[];
  types: EntityRef[];
  countries: EntityRef[];
  territories: EntityRef[];
  operators: EntityRef[];
  subjects: EntityRef[];
  addresses: { text: string; language: string }[];
  websites: string[];
  images: string[];
  inception: { time: string; precision: number }[];
  coordinates: Coordinate[];
  claim_states: Record<string, string[]>;
  revision_id: number | null;
  modified: string | null;
  review_status: 'unreviewed';
  country_membership: 'declared' | 'territorial-query' | 'search-unconfirmed';
  entity_role?:'class'|'instance-candidate';
  selection_country_qid: string;
  /** Audit records added by the classification review (not part of the official snapshot). */
  audit_status?: AuditStatus; audit_note?: string;
}
export type AuditStatus='outside-query'|'possible-omission';
export interface Dataset {
  schema_version: '1.0'; dataset_id: string; generated_at: string;
  country_qid: string; source: 'Wikidata'; license: 'CC0-1.0'; manifest_path: string;
  records: Institution[];
  counts: {total: number; scientific: number; with_coordinates: number; without_coordinates: number; generic_candidates: number};
  wdqs_links: { table: string; map: string };
  type_counts: { qid: string; label: string; count: number }[];
}
export interface Country {
  code: string; name: string; qid: string; center: number[]; zoom: number;
  externalDirectory: string; verifiedAudit: boolean;
}
export interface SnapshotStatus {
  status: 'success' | 'error'; last_attempt_at: string; error: string | null;
  retained_snapshot?: boolean;
}
export interface LoadResult { dataset: Dataset | null; status: SnapshotStatus | null; error: string | null }
// Legacy stage-1 draft contracts. Current local review contract: domain/research.ts (v2).
export interface Evidence { url: string; excerpt: string; retrieved_at: string; source_date: string | null; page: string | null }
export interface Proposal {
  id: string; qid: string | null; institution_name: string; property: string;
  current_value: unknown; proposed_value: unknown; evidence: Evidence[]; justification: string;
  status: 'draft' | 'pending' | 'needs-evidence' | 'approved-local' | 'rejected';
}
export interface ReviewEvent { proposal_id: string; reviewer_id: string; decision: Proposal['status']; justification: string; created_at: string }

export interface ExternalInstitution extends Omit<Institution,'qid'|'review_status'|'country_membership'> {
  id:string; qid:null; review_status:'pending-investigation';country_membership:'external-source';
  external_source_id:string; external_theme:string; external_urls:string[];external_city?:string;external_province?:string;
  consulted_facts?:{learning?:string;hours?:string;prices?:string;source_url:string;consulted_on:string;status:string};
  audit_status?: AuditStatus; audit_note?: string;
  /** Reviewed Mapa Vivo classification of an external record (with documentary evidence). */
  mv_classification?: {primary:string|null;secondary:string[];multidisciplinary:boolean;evidence:{source:string;detail:string}[];proposed_class:string};
}
export type CatalogRecord=Institution|ExternalInstitution;
