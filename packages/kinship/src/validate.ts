import { FamilyGraph } from './graph.js';
import { fullName } from './names.js';
import type { TreeData } from './types.js';

export type TreeIssueCode =
  | 'duplicate_id'
  | 'founders_union_missing'
  | 'union_partner_missing'
  | 'union_same_partner'
  | 'child_link_broken'
  | 'child_is_partner'
  | 'multiple_birth_parents'
  | 'cycle'
  | 'disconnected_person';

export interface TreeIssue {
  code: TreeIssueCode;
  severity: 'error' | 'warning';
  message: string;
  ids: string[];
}

/**
 * Revisa la consistencia de un árbol. Los registros rechazados se ignoran
 * (las referencias a ellos no cuentan como rotas).
 */
export function validateTree(data: TreeData): TreeIssue[] {
  const issues: TreeIssue[] = [];
  const err = (code: TreeIssueCode, message: string, ...ids: string[]) =>
    issues.push({ code, severity: 'error', message, ids });
  const warn = (code: TreeIssueCode, message: string, ...ids: string[]) =>
    issues.push({ code, severity: 'warning', message, ids });

  const allPersonIds = new Set<string>();
  const activePersonIds = new Set<string>();
  for (const p of data.persons) {
    if (allPersonIds.has(p.id)) err('duplicate_id', `Id de persona repetido: ${p.id}.`, p.id);
    allPersonIds.add(p.id);
    if (p.status !== 'rejected') activePersonIds.add(p.id);
  }

  const unionsById = new Map<string, TreeData['unions'][number]>();
  for (const u of data.unions) {
    if (unionsById.has(u.id)) err('duplicate_id', `Id de unión repetido: ${u.id}.`, u.id);
    unionsById.set(u.id, u);
    for (const pid of [u.partnerAId, u.partnerBId]) {
      if (pid && !allPersonIds.has(pid)) err('union_partner_missing', `La unión ${u.id} apunta a una persona inexistente (${pid}).`, u.id, pid);
    }
    if (u.partnerBId && u.partnerAId === u.partnerBId) err('union_same_partner', `La unión ${u.id} tiene a la misma persona dos veces.`, u.id);
  }

  if (!unionsById.has(data.foundersUnionId)) {
    err('founders_union_missing', 'El árbol no tiene unión fundadora.', data.foundersUnionId);
  }

  const birthParents = new Map<string, string[]>();
  const parentsOf = new Map<string, string[]>();
  for (const c of data.children) {
    const u = unionsById.get(c.unionId);
    if (!u || !allPersonIds.has(c.personId)) {
      err('child_link_broken', `Vínculo de hijo roto (${c.unionId} → ${c.personId}).`, c.unionId, c.personId);
      continue;
    }
    if (u.partnerAId === c.personId || u.partnerBId === c.personId) {
      err('child_is_partner', `${c.personId} aparece como hijo y como integrante de la misma unión.`, c.unionId, c.personId);
      continue;
    }
    if (!activePersonIds.has(c.personId)) continue;
    if (c.kind === 'biological') {
      const list = birthParents.get(c.personId) ?? [];
      list.push(c.unionId);
      birthParents.set(c.personId, list);
    }
    const parents = parentsOf.get(c.personId) ?? [];
    for (const pid of [u.partnerAId, u.partnerBId]) if (pid && activePersonIds.has(pid)) parents.push(pid);
    parentsOf.set(c.personId, parents);
  }

  for (const [personId, unions] of birthParents) {
    if (unions.length > 1) warn('multiple_birth_parents', `${personId} tiene más de una unión biológica.`, personId, ...unions);
  }

  // Ciclos: alguien que termina siendo su propio ancestro.
  const state = new Map<string, 'visiting' | 'done'>();
  const reported = new Set<string>();
  const visit = (id: string, path: string[]) => {
    const s = state.get(id);
    if (s === 'done') return;
    if (s === 'visiting') {
      const cycle = path.slice(path.indexOf(id));
      const key = [...cycle].sort().join('|');
      if (!reported.has(key)) {
        reported.add(key);
        err('cycle', `Ciclo en el linaje: ${[...cycle, id].join(' → ')}.`, ...cycle);
      }
      return;
    }
    state.set(id, 'visiting');
    for (const parent of parentsOf.get(id) ?? []) visit(parent, [...path, id]);
    state.set(id, 'done');
  };
  for (const id of activePersonIds) visit(id, []);

  if (unionsById.has(data.foundersUnionId) && !issues.some((i) => i.severity === 'error')) {
    const graph = new FamilyGraph(data);
    for (const p of graph.persons) {
      if (graph.generationOf(p.id) === null) {
        warn('disconnected_person', `${fullName(p)} no está conectado/a con los fundadores.`, p.id);
      }
    }
  }

  return issues;
}
