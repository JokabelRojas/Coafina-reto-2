// Visual identity of the Mapa Vivo taxonomy: icons, chips, markers, legend,
// filters and statistics. Every color, icon and name comes from config/taxonomy.json.
import {
  Atom, Binary, Bone, Bot, Calculator, ChartColumn, ChevronDown, CircleHelp, Code, Cog, Coins, Cpu, FlaskConical, Handshake, Landmark,
  Languages, Layers, Leaf, Map as MapIcon, Microscope, Monitor, Mountain, Orbit, PersonStanding, Rocket, Shovel, Sigma, Sprout, Stethoscope,
  Telescope, TrainFront, Users, Waves, Wheat, Zap, Brain,
} from 'lucide';
import type { IconNode } from 'lucide';
import { taxonomy, lookup, complementary } from '../domain/taxonomy-config';
import type { Classification, TaxonomyFilter, WikidataProposal } from '../domain/taxonomy';
import { esc } from './utils';

const ICONS: Record<string, IconNode> = {
  Atom, Binary, Bone, Bot, Calculator, ChartColumn, ChevronDown, CircleHelp, Code, Cog, Coins, Cpu, FlaskConical, Handshake, Landmark,
  Languages, Layers, Leaf, Map: MapIcon, Microscope, Monitor, Mountain, Orbit, PersonStanding, Rocket, Shovel, Sigma, Sprout, Stethoscope,
  Telescope, TrainFront, Users, Waves, Wheat, Zap, Brain,
};
const attrs = (a: Record<string, string | number | undefined>) => Object.entries(a).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}="${esc(v)}"`).join(' ');
export function lucide(name: string, size = 16, extra = ''): string {
  const node = ICONS[name] || ICONS.CircleHelp;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" class="lucide ${extra}">${node.map(([tag, a]) => `<${tag} ${attrs(a as Record<string, string>)}/>`).join('')}</svg>`;
}

/** Icon shown for a record: PL, MD, pending, or the primary discipline (falls back to the branch). */
export function visualOf(c: Classification): { id: string; name: string; color: string; icon: string } {
  if (c.marker === 'PL') return lookup('PL');
  if (c.marker === 'MD') return lookup('MD');
  if (c.marker === 'PEND') return lookup('PEND');
  if (c.primaryDiscipline) { const d = lookup(c.primaryDiscipline); return { ...d, color: lookup(c.primaryBranch!).color }; }
  return lookup(c.primaryBranch!);
}

export function chip(id: string, opts: { role?: string; small?: boolean } = {}): string {
  const v = lookup(id);
  return `<span class="tx-chip ${opts.small ? 'tx-chip-small' : ''}" style="--tx:${v.color}" title="${esc(v.id + ' · ' + v.name)}">${lucide(v.icon, opts.small ? 12 : 14)}<span class="tx-code">${esc(v.id)}</span><span class="tx-name">${esc(v.name)}</span>${opts.role ? `<span class="tx-role">${esc(opts.role)}</span>` : ''}</span>`;
}

export function auditLabel(c: Classification, hasProposal: boolean): { text: string; cls: string } {
  switch (c.audit) {
    case 'official': return { text: 'Alcance oficial del reto', cls: 'official' };
    case 'outside-query': return { text: hasProposal ? 'Fuera de la consulta oficial · propuesta de mejora' : 'Fuera de la consulta oficial · por revisar', cls: 'outside' };
    case 'possible-omission': return { text: 'Posible omisión · fuente externa sin QID', cls: 'omission' };
    case 'external-selection': return { text: 'Selección externa · por revisar', cls: 'omission' };
    default: return { text: hasProposal ? 'Inventario Wikidata · propuesta de reclasificación' : 'Inventario Wikidata · fuera del alcance', cls: hasProposal ? 'outside' : 'inventory' };
  }
}

/** Compact classification line for cards, table and search results. */
export function chipsCompact(c: Classification): string {
  const head = c.marker === 'PL' ? chip('PL', { small: true }) : c.primaryDiscipline ? chip(c.primaryDiscipline, { small: true }) : c.primaryBranch ? chip(c.primaryBranch, { small: true }) : c.marker === 'MD' ? chip('MD', { small: true }) : chip('PEND', { small: true });
  const extra = c.disciplines.filter(d => d !== c.primaryDiscipline).length;
  return `<span class="tx-compact">${head}${c.marker === 'PL' && c.primaryDiscipline ? chip(c.primaryDiscipline, { small: true }) : ''}${c.multidisciplinary && c.marker !== 'MD' ? chip('MD', { small: true }) : ''}${extra ? `<span class="tx-more" title="Disciplinas secundarias">+${extra}</span>` : ''}</span>`;
}

export function markerHTML(c: Classification, selected: boolean): { html: string; className: string } {
  const v = visualOf(c);
  const badge = c.marker === 'branch' && c.multidisciplinary ? `<i class="tx-badge" title="Multidisciplinario">${lucide('Layers', 10)}</i>` : c.marker === 'PEND' ? '<i class="tx-badge pending" title="Clasificación pendiente">?</i>' : '';
  const ring = c.audit === 'possible-omission' || c.audit === 'outside-query' ? ' tx-audit' : '';
  return { className: `museum-marker tx-marker tx-${c.marker}${ring}${selected ? ' selected-marker' : ''}`, html: `<span style="--tx:${v.color}">${lucide(v.icon, 18)}</span>${badge}` };
}

export function legendHTML(counts: Record<string, number>, hidden: Set<string>): string {
  const items = [...taxonomy.branches.map(b => ({ id: b.id, name: b.name, color: b.color, icon: b.icon })), { ...complementary.PL }, { ...complementary.MD }, { ...taxonomy.pending }];
  return `<p class="tx-legend-head">Por categoría principal · toca para mostrar u ocultar</p><ul>${items.map(i => `<li><button type="button" class="tx-legend-item" data-legend-toggle="${i.id}" aria-pressed="${!hidden.has(i.id)}" style="--tx:${i.color}"><span class="tx-swatch">${lucide(i.icon, 13)}</span><span class="tx-legend-name"><b>${esc(i.id)}</b> ${esc(i.name)}</span><span class="tx-count">${counts[i.id] ?? 0}</span></button></li>`).join('')}</ul><p class="tx-legend-note">${lucide('Layers', 11)} indica multidisciplinario · anillo discontinuo: posible omisión o fuera de la consulta oficial.</p>`;
}

export function filterPanelHTML(f: TaxonomyFilter, counts: Record<string, number>, expanded: Set<string>, official: boolean, officialCount: number): string {
  const checked = (on: boolean) => (on ? 'checked' : '');
  return `<div class="tx-filter" role="group" aria-label="Filtros por rama y disciplina">
    <label class="tx-official"><input type="checkbox" id="tx-official" ${checked(official)}><span><strong>Alcance oficial del reto</strong><small>Jerarquía de museo de ciencias de Wikidata y planetarios · ${officialCount} instituciones</small></span></label>
    <div class="tx-mode" role="radiogroup" aria-label="Tipo de coincidencia"><span>Coincidencia</span><label><input type="radio" name="tx-mode" value="or" ${checked(f.mode === 'or')}> OR · alguna</label><label><input type="radio" name="tx-mode" value="and" ${checked(f.mode === 'and')}> AND · todas</label></div>
    <ul class="tx-tree">${taxonomy.branches.map(b => {
      const some = f.disciplines.some(d => d.startsWith(b.id));
      const open = expanded.has(b.id);
      return `<li style="--tx:${b.color}"><div class="tx-branch-row"><label class="tx-check"><input type="checkbox" data-tx-branch="${b.id}" ${checked(f.branches.includes(b.id))} ${some && !f.branches.includes(b.id) ? 'data-indeterminate="true"' : ''}><span class="tx-swatch">${lucide(b.icon, 13)}</span><span><b>${b.id}</b> ${esc(b.name)}</span></label><span class="tx-count" aria-label="${counts[b.id] ?? 0} instituciones">${counts[b.id] ?? 0}</span><button type="button" class="tx-expand" data-tx-expand="${b.id}" aria-expanded="${open}" aria-controls="tx-sub-${b.id}" aria-label="${open ? 'Contraer' : 'Expandir'} ${esc(b.name)}">${lucide('ChevronDown', 14)}</button></div>
      <ul class="tx-sub" id="tx-sub-${b.id}" ${open ? '' : 'hidden'}>${b.disciplines.map(d => `<li><label class="tx-check"><input type="checkbox" data-tx-discipline="${d.id}" ${checked(f.disciplines.includes(d.id))}><span class="tx-swatch small">${lucide(d.icon, 12)}</span><span><b>${d.id}</b> ${esc(d.name)}</span></label><span class="tx-count">${counts[d.id] ?? 0}</span></li>`).join('')}</ul></li>`;
    }).join('')}
    <li style="--tx:${complementary.PL.color}"><div class="tx-branch-row"><label class="tx-check"><input type="checkbox" data-tx-flag="planetarium" ${checked(f.planetarium)}><span class="tx-swatch">${lucide('Orbit', 13)}</span><span><b>PL</b> Planetarios</span></label><span class="tx-count">${counts.PL ?? 0}</span></div></li>
    <li style="--tx:${complementary.MD.color}"><div class="tx-branch-row"><label class="tx-check"><input type="checkbox" data-tx-flag="multidisciplinary" ${checked(f.multidisciplinary)}><span class="tx-swatch">${lucide('Layers', 13)}</span><span><b>MD</b> Multidisciplinarios</span></label><span class="tx-count">${counts.MD ?? 0}</span></div></li>
    <li style="--tx:${taxonomy.pending.color}"><div class="tx-branch-row"><label class="tx-check"><input type="checkbox" data-tx-flag="pending" ${checked(f.pending)}><span class="tx-swatch">${lucide('CircleHelp', 13)}</span><span>Clasificación pendiente</span></label><span class="tx-count">${counts.PEND ?? 0}</span></div></li></ul>
    <button type="button" class="text-button" id="tx-clear">Limpiar filtros temáticos</button>
    <p class="tx-note">Taxonomía educativa propia de Mapa Vivo; no es una clasificación oficial de UNESCO ni de Wikimedia. Los contadores cuentan instituciones únicas; una institución puede sumar en varias ramas.</p>
  </div>`;
}

export function statsHTML(counts: Record<string, number>, total: number, officialInView: number, auditInView: number): string {
  const rows = [...taxonomy.branches.map(b => ({ id: b.id, name: b.name, color: b.color, icon: b.icon })), { ...complementary.PL }, { ...complementary.MD }, { ...taxonomy.pending }];
  const max = Math.max(1, ...rows.map(r => counts[r.id] ?? 0));
  return `<p class="tx-stats-total"><strong>${total}</strong> instituciones únicas · <strong>${officialInView}</strong> del alcance oficial · <strong>${auditInView}</strong> posibles omisiones o propuestas</p>
  <ul class="tx-bars" aria-label="Instituciones por rama">${rows.map(r => `<li style="--tx:${r.color}"><span class="tx-bar-label">${lucide(r.icon, 12)} <b>${r.id}</b> ${esc(r.name)}</span><span class="tx-bar-track" aria-hidden="true"><span class="tx-bar" style="width:${((counts[r.id] ?? 0) / max) * 100}%"></span></span><span class="tx-bar-value">${counts[r.id] ?? 0}</span></li>`).join('')}</ul>
  <p class="tx-note">Una institución con varias ramas aparece en cada una; el total no se duplica.</p>`;
}

export function detailBlockHTML(c: Classification, auditNote?: string): string {
  const section = (title: string, body: string) => `<div class="tx-prov"><h4>${title}</h4>${body}</div>`;
  const wd = c.provenance.wikidata.length ? c.provenance.wikidata.map(w => `<span class="tag">${esc(w.label)} · ${esc(w.qid)}</span>`).join('') : '<span class="muted">Sin clase de Wikidata con correspondencia temática.</span>';
  const ext = c.provenance.external.length ? c.provenance.external.map(e => `<p><strong>«${esc(e.original || 'sin tipología')}»</strong><br><small>${esc(e.source)}${e.page ? ', p. ' + e.page : ''}${e.confidence ? ' · identidad ' + esc(e.confidence) : ''}</small></p>`).join('') : '<span class="muted">Sin registro vinculado en las fuentes externas.</span>';
  const mv = `<div class="tx-roles">${c.marker === 'PL' ? chip('PL', { role: 'tipo institucional' }) : ''}${c.primaryDiscipline ? chip(c.primaryDiscipline, { role: 'disciplina principal' }) : c.primaryBranch ? chip(c.primaryBranch, { role: 'rama principal · disciplina sin asignar' }) : ''}${c.secondaryDisciplines.map(d => chip(d, { role: 'secundaria' })).join('')}${c.branches.filter(b => b !== c.primaryBranch).map(b => chip(b, { role: 'rama relacionada' })).join('')}${c.multidisciplinary ? chip('MD', { role: 'atributo' }) : ''}${c.pending ? chip('PEND') : ''}</div>${c.tags.length ? `<p class="tx-tags">${c.tags.map(t => `<span>#${esc(t)}</span>`).join(' ')}</p>` : ''}<p class="source-note">${c.provenance.mapaVivo.method === 'review' ? 'Revisión manual del equipo' : c.provenance.mapaVivo.method === 'rules' ? 'Asignación automática por reglas documentadas' : 'Sin evidencia suficiente: disciplina sin asignar'}${c.provenance.mapaVivo.evidence.length ? ': ' + c.provenance.mapaVivo.evidence.map(e => esc(e.source + ' — ' + e.detail)).join('; ') : '.'}</p>`;
  const proposed = c.provenance.proposed.length ? c.provenance.proposed.map((p: WikidataProposal) => `<div class="related-proposal"><span class="tag pending">${esc(p.id)} · borrador listo para edición manual</span><p><strong>${esc(p.prop)}</strong>: ${esc(p.current)} → <strong>${esc(p.proposed)}</strong></p><p class="source-note">${esc(p.source)}${p.url ? ` · <a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">fuente</a>` : ''}</p></div>`).join('') : '<span class="muted">Sin propuesta registrada.</span>';
  const audit = auditLabel(c, c.provenance.proposed.length > 0);
  return `<section class="tx-detail" aria-labelledby="tx-detail-title"><h3 id="tx-detail-title">Clasificación temática</h3><p><span class="tx-audit-tag ${audit.cls}">${esc(audit.text)}</span></p>${auditNote ? `<p class="source-note">${esc(auditNote)}</p>` : ''}
  ${section('Mapa Vivo · clasificación educativa', mv)}${section('Wikidata · clasificación original', wd)}${section('Fuentes externas · clasificación original', ext)}${section('Propuesta de mejora para Wikidata', proposed)}
  <p class="tx-note">CN, CS, CA, CF, PL y MD son identificadores internos de Mapa Vivo, no QID de Wikidata.</p></section>`;
}
