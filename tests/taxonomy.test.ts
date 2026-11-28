import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classify, index, matchesTaxonomy, taxonomyCounts, typologyDisciplines, parseTaxonomyFilter, serializeTaxonomyFilter, emptyTaxonomyFilter } from '../src/domain/taxonomy.ts';
import type { Taxonomy, ClassificationData } from '../src/domain/taxonomy.ts';
import { applyLayers, filterRecords, isScientific, keyOf } from '../src/domain/catalog.ts';
import type { CatalogRecord, Dataset, Institution } from '../src/domain/types.ts';

const t = JSON.parse(readFileSync('config/taxonomy.json', 'utf8')) as Taxonomy;
const ix = index(t);
const data = JSON.parse(readFileSync('public/data/classification.json', 'utf8')) as ClassificationData & { omissions: { id: string; country: string }[]; outside_records: Record<string, Institution[]> };
const ds = (c: string) => JSON.parse(readFileSync(`public/data/${c}.json`, 'utf8')) as Dataset;
// Explicit synthetic fixture, restricted to tests.
const base: Institution = {
  qid: 'Q999999998', labels: { es: 'DEMOSTRACIÓN', en: null }, descriptions: { es: null, en: null }, aliases: { es: [], en: [] },
  scope_roots: [], types: [], countries: [], territories: [], addresses: [], websites: [], coordinates: [], operators: [], subjects: [], images: [], inception: [],
  claim_states: {}, revision_id: null, modified: null, review_status: 'unreviewed', country_membership: 'declared', selection_country_qid: 'Q419',
};

test('central configuration: unique ids, valid colors, every discipline inherits its branch color', () => {
  const ids = [...t.branches.flatMap(b => [b.id, ...b.disciplines.map(d => d.id)]), ...t.complementary.map(c => c.id)];
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(t.branches.map(b => [b.id, b.color, b.icon]), [['CN', '#16A34A', 'Leaf'], ['CS', '#9333EA', 'Users'], ['CA', '#2563EB', 'Cpu'], ['CF', '#D97706', 'Calculator']]);
  assert.deepEqual(t.complementary.map(c => [c.id, c.color, c.icon]), [['PL', '#4F46E5', 'Orbit'], ['MD', '#64748B', 'Layers']]);
  for (const b of t.branches) for (const d of b.disciplines) { assert.ok(d.id.startsWith(b.id)); assert.equal(ix.discipline.get(d.id)!.branch.color, b.color); }
  for (const r of t.wikidataClassRules.rules) for (const d of r.disciplines) assert.ok(ix.discipline.has(d), d);
  assert.ok(!ids.some(id => /^Q\d+$/.test(id)), 'internal ids are not QIDs');
});

test('paleontological museum: primary CN07, secondary CN03 and CN05, single branch', () => {
  const c = classify({ ...base, types: [{ qid: 'Q65611482', label: 'museo paleontológico' }], scope_roots: ['Q588140'] }, t, ix, null);
  assert.equal(c.primaryDiscipline, 'CN07'); assert.deepEqual(c.secondaryDisciplines, ['CN03', 'CN05']);
  assert.deepEqual(c.branches, ['CN']); assert.equal(c.multidisciplinary, false); assert.equal(c.marker, 'branch'); assert.equal(c.audit, 'official');
});

test('planetarium keeps the PL type and links to CN04', () => {
  const c = classify({ ...base, types: [{ qid: 'Q148319', label: 'planetario' }], scope_roots: ['Q148319'] }, t, ix, null);
  assert.equal(c.institutionType, 'PL'); assert.equal(c.marker, 'PL'); assert.equal(c.primaryDiscipline, 'CN04');
});

test('no evidence leaves the discipline unassigned and marks it pending', () => {
  const c = classify({ ...base, types: [{ qid: 'Q33506', label: 'museo' }] }, t, ix, null);
  assert.equal(c.primaryDiscipline, null); assert.equal(c.pending, true); assert.equal(c.marker, 'PEND');
});

test('multidisciplinary without predominant branch uses the MD marker; with a primary it keeps the branch color', () => {
  const md = classify({ ...base, qid: 'Q141943015' }, t, ix, data);
  assert.equal(md.multidisciplinary, true); assert.equal(md.primaryBranch, null); assert.equal(md.marker, 'MD');
  const withPrimary = classify({ ...base, qid: 'Q27888295' }, t, ix, data);
  assert.equal(withPrimary.marker, 'branch'); assert.equal(withPrimary.primaryBranch, 'CS'); assert.equal(withPrimary.multidisciplinary, true);
});

test('directory typology: "historia natural" is not read as history', () => {
  assert.deepEqual(typologyDisciplines(t, 'Arqueológica e historia natural').disciplines, ['CN07', 'CS05']);
  assert.deepEqual(typologyDisciplines(t, 'Histórica').disciplines, ['CS06']);
});

test('provenance stays separate: Wikidata, external, Mapa Vivo and proposals', () => {
  const c = classify({ ...base, qid: 'Q17623108', types: [{ qid: 'Q33506', label: 'museo' }] }, t, ix, data);
  assert.equal(c.provenance.wikidata.length, 0);
  assert.equal(c.provenance.external[0].original, 'Ciencia y tecnología');
  assert.equal(c.provenance.mapaVivo.method, 'review'); assert.ok(c.provenance.mapaVivo.evidence.length);
  assert.equal(c.provenance.proposed[0].id, 'MV-07'); assert.equal(c.primaryDiscipline, 'CA01');
});

test('OR / AND filters; a branch means membership, not every discipline', () => {
  const paleo = classify({ ...base, types: [{ qid: 'Q65611482', label: 'museo paleontológico' }] }, t, ix, null);
  const med = classify({ ...base, types: [{ qid: 'Q3329663', label: 'museo médico' }] }, t, ix, null);
  const f = { ...emptyTaxonomyFilter(), branches: ['CN'] };
  assert.equal(matchesTaxonomy(paleo, f), true);
  const or = { ...emptyTaxonomyFilter(), disciplines: ['CN07', 'CA01'] };
  assert.deepEqual([paleo, med].map(c => matchesTaxonomy(c, or)), [true, true]);
  const and = { ...or, mode: 'and' as const };
  assert.deepEqual([paleo, med].map(c => matchesTaxonomy(c, and)), [false, false]);
  assert.equal(matchesTaxonomy(paleo, { ...emptyTaxonomyFilter(), mode: 'and', disciplines: ['CN07', 'CN03'] }), true);
  assert.equal(matchesTaxonomy(med, { ...emptyTaxonomyFilter(), planetarium: true }), false);
});

test('counters count unique institutions', () => {
  const paleo = classify({ ...base, types: [{ qid: 'Q65611482', label: 'museo paleontológico' }, { qid: 'Q1970365', label: 'museo de historia natural' }] }, t, ix, null);
  const counts = taxonomyCounts([paleo], t);
  assert.equal(counts.CN, 1); assert.equal(counts.CN07, 1); assert.equal(counts.CN03, 1);
});

test('filter state round-trips through the URL', () => {
  const f = parseTaxonomyFilter('CN,CA01,PL,MD,XX,Q588140', 'and', t);
  assert.deepEqual([f.branches, f.disciplines, f.planetarium, f.multidisciplinary, f.mode], [['CN'], ['CA01'], true, true, 'and']);
  assert.equal(serializeTaxonomyFilter(f), 'CN,CA01,PL,MD');
});

test('official counts are not altered and audit records never duplicate snapshot QIDs', () => {
  for (const [code, official] of [['ec', 2], ['ve', 7], ['pe', 14]] as const) {
    const d = ds(code);
    assert.equal(d.records.filter(isScientific).length, official);
    assert.equal(d.counts.scientific, official);
    const keys = new Set(d.records.map(r => r.qid));
    for (const r of data.outside_records[code] || []) { assert.equal(keys.has(r.qid), false, r.qid); assert.equal(r.scope_roots.length, 0); }
    const audit = (data.outside_records[code] || []) as CatalogRecord[];
    const official2 = filterRecords(applyLayers([...d.records, ...audit], { science: true, external: true, generic: false, verified: true, inventory: false, audit: true }).filter(r => !r.audit_status), { search: '', scope: 'science', type: '', info: '' });
    assert.equal(official2.length, official);
    assert.equal(new Set(official2.map(keyOf)).size, official2.length);
  }
});

test('every proposal has a QID, a source and a justification; 5 to 10 proposals', () => {
  assert.ok(data.proposals.length >= 5 && data.proposals.length <= 10);
  for (const p of data.proposals) { assert.match(p.qid, /^Q\d+$/); assert.ok(p.source.length > 20); assert.ok(p.why.length > 20); }
  assert.ok(data.omissions.every(o => o.id && o.country));
});
