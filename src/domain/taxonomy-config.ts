// Single entry point to the central taxonomy configuration (config/taxonomy.json).
import raw from '../../config/taxonomy.json';
import { index } from './taxonomy';
import type { Taxonomy } from './taxonomy';

export const taxonomy = raw as unknown as Taxonomy;
export const tx = index(taxonomy);
export const complementary = Object.fromEntries(taxonomy.complementary.map(c => [c.id, c])) as Record<'PL' | 'MD', Taxonomy['complementary'][number]>;

/** Name, color and icon for any internal identifier (branch, discipline, PL, MD, PEND). */
export function lookup(id: string): { id: string; name: string; color: string; icon: string; branch?: string } {
  const b = tx.branch.get(id as never);
  if (b) return { id, name: b.name, color: b.color, icon: b.icon };
  const d = tx.discipline.get(id);
  if (d) return { id, name: d.name, color: d.branch.color, icon: d.icon, branch: d.branch.id };
  if (id === 'PL' || id === 'MD') { const c = complementary[id]; return { id, name: c.name, color: c.color, icon: c.icon }; }
  const p = taxonomy.pending;
  return { id: p.id, name: p.name, color: p.color, icon: p.icon };
}
