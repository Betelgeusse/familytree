import { KinshipError } from './errors.js';
import type { ChildKind, ChildLink, Person, TreeData, Union } from './types.js';

const CHILD_KIND_RANK: Record<ChildKind, number> = { biological: 0, adopted: 1, step: 2 };

export interface Ascent {
  /** Del ancestro de partida hacia arriba, hasta el ancestro de generación 1 (sin fundadores). */
  line: Person[];
  /** La unión de generación 0 a la que se llega (normalmente la fundadora). */
  topUnion: Union;
}

/**
 * Índices de solo lectura sobre los datos de un árbol.
 *
 * - Las personas `rejected` se ignoran por completo; las `pending` forman parte de la estructura.
 * - La generación de una persona es su distancia desde los fundadores (fundadores = 0).
 *   Las parejas que "entran" a la familia heredan la generación de su pareja.
 * - La rama de una persona es su ancestro de generación 1 (cada hijo de los fundadores define una).
 */
export class FamilyGraph {
  readonly foundersUnionId: string;
  /** Datos ya saneados (sin rechazados ni referencias rotas). */
  readonly data: TreeData;

  private readonly personsById = new Map<string, Person>();
  private readonly unionsById = new Map<string, Union>();
  private readonly unionsByPerson = new Map<string, Union[]>();
  private readonly childLinksByUnion = new Map<string, ChildLink[]>();
  private readonly parentLinksByPerson = new Map<string, ChildLink[]>();
  private readonly bloodGen = new Map<string, number>();
  private readonly inLawGen = new Map<string, number>();
  private readonly unionGen = new Map<string, number>();
  private readonly branchByPerson = new Map<string, string | null>();

  constructor(input: TreeData) {
    this.foundersUnionId = input.foundersUnionId;

    for (const p of input.persons) {
      if (p.status !== 'rejected' && !this.personsById.has(p.id)) this.personsById.set(p.id, p);
    }

    for (const u of input.unions) {
      if (this.unionsById.has(u.id)) continue;
      const a = this.personsById.has(u.partnerAId) ? u.partnerAId : null;
      const b = u.partnerBId && this.personsById.has(u.partnerBId) ? u.partnerBId : null;
      if (!a && !b) continue;
      const union: Union = a ? { ...u, partnerAId: a, partnerBId: b } : { ...u, partnerAId: b!, partnerBId: null };
      this.unionsById.set(union.id, union);
      for (const pid of [union.partnerAId, union.partnerBId]) {
        if (pid) push(this.unionsByPerson, pid, union);
      }
    }

    const children: ChildLink[] = [];
    for (const c of input.children) {
      if (!this.unionsById.has(c.unionId) || !this.personsById.has(c.personId)) continue;
      const union = this.unionsById.get(c.unionId)!;
      if (union.partnerAId === c.personId || union.partnerBId === c.personId) continue;
      children.push(c);
      push(this.childLinksByUnion, c.unionId, c);
      push(this.parentLinksByPerson, c.personId, c);
    }

    if (!this.unionsById.has(this.foundersUnionId)) {
      throw new KinshipError('founders_union_missing', 'El árbol no tiene una unión fundadora válida.');
    }

    this.data = {
      foundersUnionId: this.foundersUnionId,
      persons: [...this.personsById.values()],
      unions: [...this.unionsById.values()],
      children,
    };

    this.computeGenerations();
  }

  /** Devuelve un grafo nuevo con registros adicionales (p. ej. nodos virtuales durante un registro). */
  extend(additions: Partial<Omit<TreeData, 'foundersUnionId'>>): FamilyGraph {
    return new FamilyGraph({
      foundersUnionId: this.foundersUnionId,
      persons: [...this.data.persons, ...(additions.persons ?? [])],
      unions: [...this.data.unions, ...(additions.unions ?? [])],
      children: [...this.data.children, ...(additions.children ?? [])],
    });
  }

  // ---------------------------------------------------------------- consultas básicas

  get foundersUnion(): Union {
    return this.unionsById.get(this.foundersUnionId)!;
  }

  get founders(): Person[] {
    return this.partnersOf(this.foundersUnion);
  }

  get persons(): Person[] {
    return this.data.persons;
  }

  person(id: string): Person | undefined {
    return this.personsById.get(id);
  }

  requirePerson(id: string): Person {
    const p = this.personsById.get(id);
    if (!p) throw new KinshipError('person_not_found', `No existe la persona ${id}.`, { personId: id });
    return p;
  }

  union(id: string): Union | undefined {
    return this.unionsById.get(id);
  }

  requireUnion(id: string): Union {
    const u = this.unionsById.get(id);
    if (!u) throw new KinshipError('union_not_found', `No existe la unión ${id}.`, { unionId: id });
    return u;
  }

  partnersOf(union: Union): Person[] {
    const out = [this.personsById.get(union.partnerAId)!];
    if (union.partnerBId) out.push(this.personsById.get(union.partnerBId)!);
    return out;
  }

  otherPartner(union: Union, personId: string): Person | undefined {
    const otherId = union.partnerAId === personId ? union.partnerBId : union.partnerAId;
    return otherId ? this.personsById.get(otherId) : undefined;
  }

  unionsOf(personId: string): Union[] {
    return this.unionsByPerson.get(personId) ?? [];
  }

  childLinksOf(unionId: string): ChildLink[] {
    return this.childLinksByUnion.get(unionId) ?? [];
  }

  childrenOf(unionId: string): Person[] {
    return this.childLinksOf(unionId).map((l) => this.personsById.get(l.personId)!);
  }

  /** Todos los hijos de una persona, de todas sus uniones. */
  childrenOfPerson(personId: string): Person[] {
    return this.unionsOf(personId).flatMap((u) => this.childrenOf(u.id));
  }

  /**
   * La unión de la que desciende la persona. Si hay varias (biológica, adoptiva…),
   * se prefiere la más cercana a los fundadores y luego la biológica.
   */
  parentUnionOf(personId: string): Union | undefined {
    const links = this.parentLinksByPerson.get(personId);
    if (!links?.length) return undefined;
    const best = [...links].sort(
      (x, y) =>
        (this.unionGen.get(x.unionId) ?? Infinity) - (this.unionGen.get(y.unionId) ?? Infinity) ||
        CHILD_KIND_RANK[x.kind] - CHILD_KIND_RANK[y.kind],
    )[0]!;
    return this.unionsById.get(best.unionId);
  }

  /** Otros hijos de la misma unión. */
  siblingsOf(personId: string): Person[] {
    const u = this.parentUnionOf(personId);
    if (!u) return [];
    return this.childrenOf(u.id).filter((p) => p.id !== personId);
  }

  // ---------------------------------------------------------------- genealogía

  /** Generación (fundadores = 0). `null` si la persona no está conectada con los fundadores. */
  generationOf(personId: string): number | null {
    return this.bloodGen.get(personId) ?? this.inLawGen.get(personId) ?? null;
  }

  /** Generación de los hijos de una unión, menos 1. `null` si la unión no está conectada. */
  generationOfUnion(unionId: string): number | null {
    return this.unionGen.get(unionId) ?? null;
  }

  /** Desciende por sangre de los fundadores (o es fundador). */
  isBlood(personId: string): boolean {
    return this.bloodGen.has(personId);
  }

  isFounder(personId: string): boolean {
    return this.bloodGen.get(personId) === 0;
  }

  /** Entró a la familia como pareja de un descendiente. */
  isInLaw(personId: string): boolean {
    return !this.bloodGen.has(personId) && this.inLawGen.has(personId);
  }

  /**
   * Id del ancestro de generación 1 que define la rama. `null` para fundadores
   * y sus parejas; `undefined` si la persona no está conectada.
   */
  branchOf(personId: string): string | null | undefined {
    return this.branchByPerson.get(personId);
  }

  /** El integrante de la unión que desciende de los fundadores (el más cercano si ambos). */
  bloodPartnerOf(union: Union): Person | undefined {
    let best: Person | undefined;
    let bestGen = Infinity;
    for (const p of this.partnersOf(union)) {
      const g = this.bloodGen.get(p.id);
      if (g !== undefined && g < bestGen) {
        best = p;
        bestGen = g;
      }
    }
    return best;
  }

  /** Camino ascendente por sangre desde una persona (generación ≥ 1) hasta la generación 0. */
  ascend(personId: string): Ascent {
    let current = this.requirePerson(personId);
    if (!this.isBlood(current.id) || this.isFounder(current.id)) {
      throw new KinshipError('not_in_family', 'Solo se puede ascender desde un descendiente.', { personId });
    }
    const line: Person[] = [];
    const seen = new Set<string>();
    for (;;) {
      line.push(current);
      seen.add(current.id);
      const u = this.parentUnionOf(current.id);
      const up = u && this.bloodPartnerOf(u);
      if (!u || !up || seen.has(up.id)) {
        throw new KinshipError('not_in_family', 'El linaje no llega a los fundadores.', { personId });
      }
      if (this.isFounder(up.id)) return { line, topUnion: u };
      current = up;
    }
  }

  // ---------------------------------------------------------------- cálculo

  private computeGenerations(): void {
    // BFS desde los fundadores. Persona → sus uniones cuesta 0; unión → hijos cuesta 1.
    // Las uniones se encolan en orden de generación no decreciente, así que la primera
    // generación asignada a cada persona es la mínima.
    const queue: { union: Union; gen: number; branch: string | null }[] = [];
    const unionBranch = new Map<string, string | null>();

    const enqueueUnionsOf = (personId: string, gen: number, branch: string | null) => {
      for (const u of this.unionsOf(personId)) {
        const prev = this.unionGen.get(u.id);
        if (prev !== undefined && prev <= gen) continue;
        this.unionGen.set(u.id, gen);
        unionBranch.set(u.id, branch);
        queue.push({ union: u, gen, branch });
      }
    };

    // La unión fundadora primero, para que sus hijos se procesen antes que los de otras uniones de los fundadores.
    this.unionGen.set(this.foundersUnionId, 0);
    unionBranch.set(this.foundersUnionId, null);
    queue.push({ union: this.foundersUnion, gen: 0, branch: null });
    for (const f of this.founders) {
      this.bloodGen.set(f.id, 0);
      this.branchByPerson.set(f.id, null);
    }
    for (const f of this.founders) enqueueUnionsOf(f.id, 0, null);

    for (let i = 0; i < queue.length; i++) {
      const { union, gen, branch } = queue[i]!;
      if (this.unionGen.get(union.id)! < gen) continue;
      for (const link of this.childLinksOf(union.id)) {
        const childGen = gen + 1;
        const prev = this.bloodGen.get(link.personId);
        if (prev !== undefined && prev <= childGen) continue;
        const childBranch = gen === 0 ? link.personId : branch;
        this.bloodGen.set(link.personId, childGen);
        this.branchByPerson.set(link.personId, childBranch);
        enqueueUnionsOf(link.personId, childGen, childBranch);
      }
    }

    for (const [unionId, gen] of this.unionGen) {
      const union = this.unionsById.get(unionId)!;
      for (const p of this.partnersOf(union)) {
        if (this.bloodGen.has(p.id)) continue;
        const prev = this.inLawGen.get(p.id);
        if (prev === undefined || gen < prev) {
          this.inLawGen.set(p.id, gen);
          this.branchByPerson.set(p.id, unionBranch.get(unionId) ?? null);
        }
      }
    }
  }
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
