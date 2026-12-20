import type { FamilyGraph } from './graph.js';
import type { Person } from './types.js';

type NameParts = Pick<Person, 'givenNames' | 'surname1' | 'surname2'> & { nickname?: string | null };

/** "María Martínez López" */
export function fullName(p: NameParts): string {
  return [p.givenNames, p.surname1, p.surname2]
    .map((s) => s?.trim())
    .filter(Boolean)
    .join(' ');
}

/** El nombre con el que la familia la llama: apodo o nombres de pila. */
export function shortName(p: NameParts): string {
  return p.nickname?.trim() || p.givenNames.trim();
}

/** Minúsculas, sin acentos ni signos, espacios colapsados: "  José  Ñúñez " → "jose nunez". */
export function normalizeName(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function bigrams(text: string): Map<string, number> {
  const s = ` ${text} `;
  const out = new Map<string, number>();
  for (let i = 0; i < s.length - 1; i++) {
    const g = s.slice(i, i + 2);
    out.set(g, (out.get(g) ?? 0) + 1);
  }
  return out;
}

/** Similitud de Dice (0–1) entre dos nombres, tolerante a acentos y mayúsculas. */
export function nameSimilarity(a: string, b: string): number {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ga = bigrams(na);
  const gb = bigrams(nb);
  let overlap = 0;
  let total = 0;
  for (const [g, n] of ga) {
    overlap += Math.min(n, gb.get(g) ?? 0);
    total += n;
  }
  for (const n of gb.values()) total += n;
  return (2 * overlap) / total;
}

/** Orden natural para listas de familiares: por año de nacimiento y luego por nombre. */
export function byAgeThenName(a: Person, b: Person): number {
  const ya = a.birthYear ?? Infinity;
  const yb = b.birthYear ?? Infinity;
  if (ya !== yb) return ya - yb;
  return fullName(a).localeCompare(fullName(b), 'es');
}

export interface SearchResult {
  person: Person;
  score: number;
}

/**
 * Búsqueda por nombre para "buscarse" en el árbol o elegir al papá/mamá.
 * Cada palabra de la búsqueda debe coincidir con el inicio de alguna palabra del nombre o apodo.
 */
export function searchPersons(graph: FamilyGraph, query: string, limit = 20): SearchResult[] {
  const terms = normalizeName(query).split(' ').filter(Boolean);
  if (!terms.length) return [];
  const results: SearchResult[] = [];
  for (const person of graph.persons) {
    const words = normalizeName(`${fullName(person)} ${person.nickname ?? ''}`).split(' ');
    let score = 0;
    let all = true;
    for (const term of terms) {
      if (words.includes(term)) score += 2;
      else if (words.some((w) => w.startsWith(term))) score += 1;
      else {
        all = false;
        break;
      }
    }
    if (all) results.push({ person, score: score / (2 * terms.length) });
  }
  return results
    .sort((a, b) => b.score - a.score || byAgeThenName(a.person, b.person))
    .slice(0, limit);
}

export interface DuplicateCandidate {
  person: Person;
  /** Similitud del nombre completo, 0–1. */
  score: number;
  /** Cuelga de la misma unión que el registro nuevo: casi seguro es la misma persona. */
  sameParents: boolean;
}

/**
 * Antes de crear a alguien, busca personas que podrían ser la misma
 * ("¿Eres tú alguna de estas personas?"). Ver SPEC §4.4.
 */
export function findPossibleDuplicates(
  graph: FamilyGraph,
  candidate: NameParts,
  options: { parentUnionId?: string; threshold?: number } = {},
): DuplicateCandidate[] {
  const threshold = options.threshold ?? 0.75;
  const target = fullName(candidate);
  const out: DuplicateCandidate[] = [];
  for (const person of graph.persons) {
    const sameParents =
      !!options.parentUnionId && graph.parentUnionOf(person.id)?.id === options.parentUnionId;
    const score = Math.max(
      nameSimilarity(target, fullName(person)),
      // Si solo dieron nombre + primer apellido, compararlo contra lo mismo.
      nameSimilarity(target, fullName({ ...person, surname2: candidate.surname2 ? person.surname2 : null })),
    );
    const givenMatch = nameSimilarity(candidate.givenNames, person.givenNames) >= 0.85;
    if (score >= threshold || (sameParents && givenMatch)) out.push({ person, score, sameParents });
  }
  return out.sort((a, b) => Number(b.sameParents) - Number(a.sameParents) || b.score - a.score);
}
