/**
 * Detección automática de la posición genealógica (SPEC §4.2).
 *
 * Un "ancla" describe dónde quiere colgarse quien se registra; `placeAnchor` la resuelve
 * contra el árbol y devuelve su linaje, generación y rama.
 */
import { KinshipError } from './errors.js';
import { conjunctionBefore, descendantNoun, parentNoun, sideFromParent, type Side } from './es/words.js';
import type { FamilyGraph } from './graph.js';
import { fullName, shortName } from './names.js';
import { rich, strong, type RichText } from './rich-text.js';
import type { Person, Sex, Union } from './types.js';

export interface NewPersonInput {
  givenNames: string;
  surname1?: string | null;
  surname2?: string | null;
  nickname?: string | null;
  sex: Sex;
  birthYear?: number | null;
  isLiving?: boolean;
  passedYear?: number | null;
}

export type Anchor =
  /** "Mi papá o mi mamá es…": descendiente directo de una persona ya registrada. */
  | { kind: 'child-of'; parentId: string; unionId?: string }
  /** Mi papá/mamá no está: lo agrego (queda pendiente) como hijo de alguien que sí está. */
  | { kind: 'child-of-new-parent'; grandparentId: string; unionId?: string; newParent: NewPersonInput }
  /** "Me casé con alguien de la familia." */
  | { kind: 'partner-of'; personId: string }
  /** "Este soy yo": reclamar un nodo existente. */
  | { kind: 'claim'; personId: string };

/** Id de la persona virtual que representa al papá/mamá faltante durante el registro. */
export const NEW_PARENT_ID = '__new_parent__';
const NEW_PARENT_UNION_ID = '__new_parent_union__';

/** Linaje de alguien (el "sujeto"), visto desde su papá/mamá hacia arriba. */
export interface Lineage {
  /** Nodo del sujeto si ya existe (se excluye de sus propios hermanos). */
  subjectId?: string;
  /** El papá o la mamá que desciende de los fundadores (distancia 1). */
  bloodParent: Person;
  /** La pareja de `bloodParent` en la unión de la que cuelga el sujeto, si existe. */
  otherParent?: Person;
  /** Unión de la que cuelga el sujeto (puede no existir aún si el papá/mamá no tiene pareja registrada). */
  parentUnion?: Union;
  /** Ancestros por sangre a partir de la distancia 2, subiendo, sin incluir a la pareja de arriba. */
  ancestors: Person[];
  /** Unión de generación 0 a la que llega el linaje (normalmente los fundadores). */
  topUnion: Union;
  /** Distancia del sujeto a `topUnion` (1 = sus papás, 2 = sus abuelos, …). */
  topDistance: number;
  /** Materno/paterno según el sexo de `bloodParent`. */
  side: Side;
}

interface PlacementBase {
  anchor: Anchor;
  /** El grafo con el que se resolvió (incluye nodos virtuales, p. ej. el papá/mamá nuevo). */
  graph: FamilyGraph;
  /** Generación de quien se registra. */
  generation: number;
  /** Rama (id del ancestro de generación 1). `null` si se registra en la generación 0 o 1. */
  branchId: string | null;
}

export type Placement =
  | (PlacementBase & {
      role: 'descendant';
      lineage: Lineage;
      /** Para `claim`: el nodo reclamado. */
      claimed?: Person;
      /** Para `child-of-new-parent`: el papá/mamá virtual (pendiente). */
      newParent?: Person;
    })
  | (PlacementBase & {
      role: 'partner';
      /** El familiar por sangre con quien se une. */
      partner: Person;
      /** Linaje de la pareja; ausente si la pareja es fundadora. */
      partnerLineage?: Lineage;
      /** Para `claim` de alguien que entró como pareja. */
      claimed?: Person;
    })
  | (PlacementBase & { role: 'founder'; claimed: Person });

export function placeAnchor(graph: FamilyGraph, anchor: Anchor): Placement {
  switch (anchor.kind) {
    case 'child-of': {
      const parent = graph.requirePerson(anchor.parentId);
      const union = resolveUnion(graph, parent, anchor.unionId);
      const lineage = lineageFrom(graph, parent, union);
      return descendantPlacement(graph, anchor, lineage);
    }

    case 'child-of-new-parent': {
      const grandparent = graph.requirePerson(anchor.grandparentId);
      let union = resolveUnion(graph, grandparent, anchor.unionId);
      const extra: Parameters<FamilyGraph['extend']>[0] = { persons: [], unions: [], children: [] };
      if (!union) {
        union = { id: NEW_PARENT_UNION_ID, partnerAId: grandparent.id, kind: 'unknown', status: 'together' };
        extra.unions!.push(union);
      }
      const np = anchor.newParent;
      const newParent: Person = {
        id: NEW_PARENT_ID,
        givenNames: np.givenNames,
        surname1: np.surname1 ?? null,
        surname2: np.surname2 ?? null,
        nickname: np.nickname ?? null,
        sex: np.sex,
        birthYear: np.birthYear ?? null,
        isLiving: np.isLiving ?? true,
        passedYear: np.passedYear ?? null,
        status: 'pending',
      };
      extra.persons!.push(newParent);
      extra.children!.push({ unionId: union.id, personId: NEW_PARENT_ID, kind: 'biological' });
      const extended = graph.extend(extra);
      const lineage = lineageFrom(extended, newParent, undefined);
      return { ...descendantPlacement(extended, anchor, lineage), newParent };
    }

    case 'partner-of': {
      const partner = graph.requirePerson(anchor.personId);
      return partnerPlacement(graph, anchor, partner);
    }

    case 'claim': {
      const claimed = graph.requirePerson(anchor.personId);
      if (graph.isFounder(claimed.id)) {
        return { role: 'founder', anchor, graph, generation: 0, branchId: null, claimed };
      }
      if (graph.isBlood(claimed.id)) {
        const union = graph.parentUnionOf(claimed.id)!;
        const lineage = lineageFrom(graph, graph.bloodPartnerOf(union)!, union, claimed.id);
        return { ...descendantPlacement(graph, anchor, lineage), claimed };
      }
      // Entró como pareja: se verifica por el linaje de su pareja.
      const partner = bloodPartnerOfInLaw(graph, claimed);
      return { ...partnerPlacement(graph, anchor, partner), claimed };
    }
  }
}

/** Linaje de un sujeto cuyo papá/mamá es `parent` (en `union`, si la hay). */
export function lineageFrom(
  graph: FamilyGraph,
  parent: Person,
  union: Union | undefined,
  subjectId?: string,
): Lineage {
  const bloodParent = graph.isBlood(parent.id) ? parent : union && graph.bloodPartnerOf(union);
  if (!bloodParent) {
    throw new KinshipError('not_in_family', `${fullName(parent)} no está conectado/a con los fundadores.`, {
      personId: parent.id,
      unionId: union?.id,
    });
  }
  const otherParent = union ? graph.otherPartner(union, bloodParent.id) : undefined;
  const side = sideFromParent(bloodParent.sex);

  if (graph.isFounder(bloodParent.id)) {
    return {
      subjectId,
      bloodParent,
      otherParent,
      parentUnion: union,
      ancestors: [],
      topUnion: union ?? graph.foundersUnion,
      topDistance: 1,
      side,
    };
  }
  const { line, topUnion } = graph.ascend(bloodParent.id);
  return {
    subjectId,
    bloodParent,
    otherParent,
    parentUnion: union,
    ancestors: line.slice(1),
    topUnion,
    topDistance: line.length + 1,
    side,
  };
}

function resolveUnion(graph: FamilyGraph, parent: Person, unionId: string | undefined): Union | undefined {
  const unions = graph.unionsOf(parent.id);
  if (unionId) {
    const u = graph.requireUnion(unionId);
    if (!unions.some((x) => x.id === u.id)) {
      throw new KinshipError('union_not_of_person', 'Esa pareja no corresponde a esta persona.', {
        personId: parent.id,
        unionId,
      });
    }
    return u;
  }
  if (unions.length <= 1) return unions[0];
  throw new KinshipError('ambiguous_union', `¿Con cuál pareja de ${shortName(parent)}?`, {
    personId: parent.id,
    options: unions.map((u) => ({ unionId: u.id, partnerId: graph.otherPartner(u, parent.id)?.id ?? null })),
  });
}

function descendantPlacement(
  graph: FamilyGraph,
  anchor: Anchor,
  lineage: Lineage,
): Extract<Placement, { role: 'descendant' }> {
  const parentGen = graph.generationOf(lineage.bloodParent.id)!;
  return {
    role: 'descendant',
    anchor,
    graph,
    generation: parentGen + 1,
    branchId: graph.branchOf(lineage.bloodParent.id) ?? null,
    lineage,
  };
}

function partnerPlacement(
  graph: FamilyGraph,
  anchor: Anchor,
  partner: Person,
): Extract<Placement, { role: 'partner' }> {
  if (!graph.isBlood(partner.id)) {
    throw new KinshipError('not_in_family', `${fullName(partner)} no desciende de los fundadores.`, {
      personId: partner.id,
    });
  }
  const base = {
    role: 'partner' as const,
    anchor,
    graph,
    generation: graph.generationOf(partner.id)!,
    branchId: graph.branchOf(partner.id) ?? null,
    partner,
  };
  if (graph.isFounder(partner.id)) return base;
  const union = graph.parentUnionOf(partner.id)!;
  return { ...base, partnerLineage: lineageFrom(graph, graph.bloodPartnerOf(union)!, union, partner.id) };
}

function bloodPartnerOfInLaw(graph: FamilyGraph, person: Person): Person {
  let best: Person | undefined;
  for (const u of graph.unionsOf(person.id)) {
    const other = graph.otherPartner(u, person.id);
    if (other && graph.isBlood(other.id)) {
      if (!best || graph.generationOf(other.id)! < graph.generationOf(best.id)!) best = other;
    }
  }
  if (!best) {
    throw new KinshipError('not_in_family', `${fullName(person)} no está conectado/a con la familia.`, {
      personId: person.id,
    });
  }
  return best;
}

// ------------------------------------------------------------------ mensaje de posición

/** "José y Rosa" (nombres cortos de una pareja). */
export function coupleNames(graph: FamilyGraph, union: Union): string {
  const names = graph.partnersOf(union).map(shortName);
  return names.length === 2 ? `${names[0]} ${conjunctionBefore(names[1]!)} ${names[1]}` : names[0]!;
}

/** ", por la rama de tu mamá, María" / ", por la rama de su papá, Juan" / ", por la rama de Alex" */
function branchClause(lineage: Lineage, possessive: 'tu' | 'su'): RichText {
  const p = lineage.bloodParent;
  if (p.sex === 'X') return rich(', por la rama de ', strong(shortName(p)));
  return rich(`, por la rama de ${possessive} ${parentNoun(p.sex)}, `, strong(shortName(p)));
}

/** "nieta de José y Rosa, por la rama de su mamá, María" */
function relationToTop(graph: FamilyGraph, lineage: Lineage, generation: number, sex: Sex | undefined, possessive: 'tu' | 'su'): RichText {
  return rich(
    `${descendantNoun(generation, sex)} de `,
    strong(coupleNames(graph, lineage.topUnion)),
    generation >= 2 && branchClause(lineage, possessive),
  );
}

/**
 * Mensaje que explica dónde quedará la persona, p. ej.
 * "Te registrarás como **nieta** de **José y Rosa**, por la rama de tu mamá, **María**."
 */
export function positionMessage(placement: Placement, options: { subjectSex?: Sex } = {}): RichText {
  const { graph } = placement;
  switch (placement.role) {
    case 'founder':
      return rich('Confirmarás que eres ', strong(fullName(placement.claimed)), ', con quien empezó esta familia.');

    case 'partner': {
      const { partner, partnerLineage } = placement;
      const who = partnerLineage
        ? rich(', ', relationToTop(graph, partnerLineage, placement.generation, partner.sex, 'su'))
        : ', con quien empezó esta familia';
      if (placement.claimed) {
        return rich('Confirmarás que eres ', strong(fullName(placement.claimed)), ', pareja de ', strong(fullName(partner)), who, '.');
      }
      return rich('Te registrarás como pareja de ', strong(fullName(partner)), who, '.');
    }

    case 'descendant': {
      const { lineage, generation } = placement;
      if (placement.claimed) {
        const c = placement.claimed;
        return rich('Confirmarás que eres ', strong(fullName(c)), ', ', relationToTop(graph, lineage, generation, c.sex, 'tu'), '.');
      }
      if (placement.newParent) {
        const np = placement.newParent;
        const gpUnion = graph.parentUnionOf(np.id)!;
        const gpNames = graph.partnersOf(gpUnion).map(fullName);
        return rich(
          `Agregarás a tu ${parentNoun(np.sex)}, `,
          strong(shortName(np)),
          `, como ${descendantNoun(1, np.sex)} de `,
          gpNames.length === 2
            ? rich(strong(gpNames[0]!), ` ${conjunctionBefore(gpNames[1]!)} `, strong(gpNames[1]!))
            : strong(gpNames[0]!),
          '. Tú quedarás como ',
          strong(descendantNoun(generation, options.subjectSex)),
          ' de ',
          strong(coupleNames(graph, lineage.topUnion)),
          '.',
        );
      }
      return rich(
        'Te registrarás como ',
        strong(descendantNoun(generation, options.subjectSex)),
        ' de ',
        strong(coupleNames(graph, lineage.topUnion)),
        generation >= 2 && branchClause(lineage, 'tu'),
        '.',
      );
    }
  }
}
