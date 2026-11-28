// Mapa Vivo thematic taxonomy: hierarchical, multiple and evidence-based.
// Pure functions only; the configuration lives in config/taxonomy.json.
import type { CatalogRecord } from './types.ts';

export type BranchId = 'CN' | 'CS' | 'CA' | 'CF';
export interface Discipline { id: string; name: string; icon: string }
export interface Branch { id: BranchId; name: string; color: string; icon: string; disciplines: Discipline[] }
export interface Complementary { id: 'PL' | 'MD'; name: string; color: string; icon: string; description: string; relatedDiscipline?: string }
export interface ClassRule { qid: string; label: string; disciplines: string[]; type?: 'PL' }
export interface TypologyRule { pattern: string; disciplines?: string[]; branch?: BranchId | null }
export interface Taxonomy {
  version: string; note: string; branches: Branch[]; complementary: Complementary[];
  pending: { id: string; name: string; color: string; icon: string; description: string };
  wikidataClassRules: { rules: ClassRule[] }; externalTypologyRules: { rules: TypologyRule[] };
}
export interface Evidence { source: string; detail: string }
export interface Override {
  primary_discipline: string | null; secondary_disciplines: string[]; branches: BranchId[]; tags: string[];
  multidisciplinary: boolean; institution_type: 'PL' | null; evidence: Evidence[]; reviewed_on: string;
}
export interface ExternalLink { id: string; name: string; original_classification: string | null; source: string; page: number | null; confidence: string; note: string }
export interface WikidataProposal {
  id: string; qid: string; country: string; name: string; prop: string; current: string; proposed: string; problem: string;
  source: string; url: string; why: string; mv: string; impact: string; priority: string; status: string; consulted_on: string;
}
export interface ClassificationData {
  overrides: Record<string, Override>; external_links: Record<string, ExternalLink[]>; proposals: WikidataProposal[];
}

export type MarkerKind = 'PL' | 'branch' | 'MD' | 'PEND';
export type AuditState = 'official' | 'wikidata-inventory' | 'outside-query' | 'possible-omission' | 'external-selection';
export interface Classification {
  primaryBranch: BranchId | null;
  primaryDiscipline: string | null;
  secondaryDisciplines: string[];
  /** All disciplines, primary first. */
  disciplines: string[];
  /** All branches, primary first. */
  branches: BranchId[];
  tags: string[];
  institutionType: 'PL' | 'museum' | 'other';
  multidisciplinary: boolean;
  pending: boolean;
  marker: MarkerKind;
  audit: AuditState;
  provenance: {
    wikidata: { qid: string; label: string; disciplines: string[] }[];
    external: { source: string; page: number | null; original: string; disciplines: string[]; branches: BranchId[]; confidence?: string | undefined }[];
    mapaVivo: { method: 'review' | 'rules' | 'none'; evidence: Evidence[] };
    proposed: WikidataProposal[];
  };
}

export const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('es');
const uniq = <T>(values: T[]): T[] => [...new Set(values)];

export function index(t: Taxonomy) {
  const discipline = new Map<string, Discipline & { branch: Branch }>();
  for (const b of t.branches) for (const d of b.disciplines) discipline.set(d.id, { ...d, branch: b });
  const branch = new Map(t.branches.map(b => [b.id, b]));
  const classRule = new Map(t.wikidataClassRules.rules.map(r => [r.qid, r]));
  return { discipline, branch, classRule };
}
export type TaxonomyIndex = ReturnType<typeof index>;
export const branchOf = (ix: TaxonomyIndex, discipline: string): BranchId | null => ix.discipline.get(discipline)?.branch.id ?? null;

/** Reads a directory typology ("Arqueológica, histórica y ciencias naturales"). */
export function typologyDisciplines(t: Taxonomy, typology: string | null | undefined): { disciplines: string[]; branches: BranchId[] } {
  let text = fold(typology || '');
  const disciplines: string[] = []; const branches: BranchId[] = [];
  for (const rule of t.externalTypologyRules.rules) {
    const re = new RegExp(rule.pattern, 'g');
    if (!re.test(text)) continue;
    text = text.replace(new RegExp(rule.pattern + '\\w*', 'g'), ' ');
    disciplines.push(...(rule.disciplines || []));
    if (rule.branch) branches.push(rule.branch);
  }
  return { disciplines: uniq(disciplines), branches: uniq(branches) };
}

export function auditState(r: CatalogRecord): AuditState {
  if (r.audit_status) return r.audit_status;
  if (!r.qid) return 'external-selection';
  return r.scope_roots.length ? 'official' : 'wikidata-inventory';
}

export function classify(r: CatalogRecord, t: Taxonomy, ix: TaxonomyIndex, data?: ClassificationData | null): Classification {
  const override = r.qid ? data?.overrides[r.qid] : undefined;
  const wikidata = r.qid ? r.types.map(type => ({ qid: type.qid, label: type.label, rule: ix.classRule.get(type.qid) }))
    .filter(x => x.rule).map(x => ({ qid: x.qid, label: x.label, disciplines: x.rule!.disciplines, type: x.rule!.type })) : [];
  const links = r.qid ? data?.external_links[r.qid] || [] : [];
  const external: Classification['provenance']['external'] = links.map(l => ({ source: l.source, page: l.page, original: l.original_classification || '', confidence: l.confidence, ...typologyDisciplines(t, l.original_classification) }));
  if (!r.qid && 'external_theme' in r && r.external_theme) {
    external.push({ source: 'external_source_id' in r ? r.external_source_id : '', page: null, original: r.external_theme, confidence: undefined, ...typologyDisciplines(t, r.external_theme) });
  }
  const own = 'mv_classification' in r ? r.mv_classification : undefined;
  const ownPrimary = own ? own.primary : undefined;
  const ownSecondary = own?.secondary || [];
  const ownMd = Boolean(own?.multidisciplinary);

  const ruleDisciplines = uniq(wikidata.flatMap(w => w.disciplines));
  const externalDisciplines = uniq(external.flatMap(e => e.disciplines));
  let primaryDiscipline: string | null = null;
  let method: Classification['provenance']['mapaVivo']['method'] = 'none';
  if (override) { primaryDiscipline = override.primary_discipline; method = 'review'; }
  else if (ownPrimary !== undefined) { primaryDiscipline = ownPrimary; method = 'review'; }
  else if (ruleDisciplines.length) { primaryDiscipline = ruleDisciplines[0]; method = 'rules'; }
  else if (externalDisciplines.length === 1) { primaryDiscipline = externalDisciplines[0]; method = 'rules'; }
  else if (externalDisciplines.length) method = 'rules';

  const isPL = wikidata.some(w => w.type === 'PL') || override?.institution_type === 'PL' || Boolean(own?.proposed_class.includes('Q148319'));
  if (isPL && !primaryDiscipline) primaryDiscipline = 'CN04';
  const all = uniq([primaryDiscipline, ...(override?.secondary_disciplines || []), ...ownSecondary, ...ruleDisciplines, ...externalDisciplines]
    .filter((d): d is string => Boolean(d && ix.discipline.has(d))));
  const disciplines = all;
  const secondaryDisciplines = all.filter(d => d !== primaryDiscipline);
  const primaryBranch0 = primaryDiscipline ? branchOf(ix, primaryDiscipline) : null;
  const extraBranches = [...(override?.branches || []), ...external.flatMap(e => e.branches)];
  const branches = uniq([primaryBranch0, ...disciplines.map(d => branchOf(ix, d)), ...extraBranches].filter((b): b is BranchId => Boolean(b)));
  const primaryBranch = primaryBranch0 ?? (branches.length === 1 ? branches[0] : null);
  const multidisciplinary = override ? override.multidisciplinary : ownMd || (branches.length >= 2 && disciplines.length >= 3);
  const pending = !isPL && branches.length === 0;
  const marker: MarkerKind = isPL ? 'PL' : primaryBranch ? 'branch' : multidisciplinary ? 'MD' : 'PEND';
  const institutionType: Classification['institutionType'] = isPL ? 'PL' : r.audit_status === 'outside-query' ? 'other' : 'museum';
  const evidence: Evidence[] = override ? override.evidence : own ? own.evidence : [
    ...wikidata.map(w => ({ source: 'Wikidata', detail: `clase declarada: ${w.label} (${w.qid})` })),
    ...external.filter(e => e.disciplines.length || e.branches.length).map(e => ({ source: e.source, detail: `${e.page ? 'p. ' + e.page + ': ' : ''}tipología «${e.original}»` })),
  ];
  return {
    primaryBranch, primaryDiscipline, secondaryDisciplines, disciplines, branches,
    tags: uniq([...(override?.tags || []), ...wikidata.map(w => w.label)]),
    institutionType, multidisciplinary, pending, marker, audit: auditState(r),
    provenance: {
      wikidata: wikidata.map(({ qid, label, disciplines: d }) => ({ qid, label, disciplines: d })),
      external, mapaVivo: { method, evidence },
      proposed: r.qid ? (data?.proposals || []).filter(p => p.qid === r.qid) : [],
    },
  };
}

export interface TaxonomyFilter {
  branches: string[]; disciplines: string[]; mode: 'or' | 'and';
  planetarium: boolean; multidisciplinary: boolean; pending: boolean;
}
export const emptyTaxonomyFilter = (): TaxonomyFilter => ({ branches: [], disciplines: [], mode: 'or', planetarium: false, multidisciplinary: false, pending: false });
export const hasTaxonomyFilter = (f: TaxonomyFilter): boolean => Boolean(f.branches.length || f.disciplines.length || f.planetarium || f.multidisciplinary || f.pending);

/** A branch term means membership in that branch, never "all of its disciplines". */
export function matchesTaxonomy(c: Classification, f: TaxonomyFilter): boolean {
  const terms: boolean[] = [
    ...f.branches.map(b => c.branches.includes(b as BranchId)),
    ...f.disciplines.map(d => c.disciplines.includes(d)),
  ];
  if (f.planetarium) terms.push(c.institutionType === 'PL');
  if (f.multidisciplinary) terms.push(c.multidisciplinary);
  if (f.pending) terms.push(c.pending);
  if (!terms.length) return true;
  return f.mode === 'and' ? terms.every(Boolean) : terms.some(Boolean);
}

/** Facet counters over unique institutions (one record = one institution). */
export function taxonomyCounts(classes: Classification[], t: Taxonomy): Record<string, number> {
  const counts: Record<string, number> = { PL: 0, MD: 0, PEND: 0 };
  for (const b of t.branches) { counts[b.id] = 0; for (const d of b.disciplines) counts[d.id] = 0; }
  for (const c of classes) {
    for (const b of c.branches) counts[b]++;
    for (const d of c.disciplines) counts[d]++;
    if (c.institutionType === 'PL') counts.PL++;
    if (c.multidisciplinary) counts.MD++;
    if (c.pending) counts.PEND++;
  }
  return counts;
}

export function serializeTaxonomyFilter(f: TaxonomyFilter): string {
  return [...f.branches, ...f.disciplines, f.planetarium ? 'PL' : '', f.multidisciplinary ? 'MD' : '', f.pending ? 'PEND' : ''].filter(Boolean).join(',');
}
export function parseTaxonomyFilter(value: string | null, mode: string | null, t: Taxonomy): TaxonomyFilter {
  const f = emptyTaxonomyFilter(); const ix = index(t);
  for (const id of (value || '').split(',').map(s => s.trim()).filter(Boolean)) {
    if (ix.branch.has(id as BranchId)) f.branches.push(id);
    else if (ix.discipline.has(id)) f.disciplines.push(id);
    else if (id === 'PL') f.planetarium = true;
    else if (id === 'MD') f.multidisciplinary = true;
    else if (id === 'PEND') f.pending = true;
  }
  f.mode = mode === 'and' ? 'and' : 'or';
  return f;
}
