/**
 * Modelo de datos del árbol (ver docs/SPEC.md §4.1).
 * Los campos opcionales aceptan `null` porque así llegan desde la base de datos.
 */

/** Se usa solo para conjugar parentescos en español. `X` produce formas neutras. */
export type Sex = 'F' | 'M' | 'X';

export type RecordStatus = 'confirmed' | 'pending' | 'rejected';

export type UnionKind = 'married' | 'partners' | 'unknown';

export type UnionStatus = 'together' | 'separated' | 'widowed';

export type ChildKind = 'biological' | 'adopted' | 'step';

/** Símbolo configurable por árbol para quienes ya partieron (SPEC §5). */
export type MemorialSymbol = 'candle' | 'dove' | 'flower' | 'none';

export interface Person {
  id: string;
  givenNames: string;
  surname1?: string | null;
  surname2?: string | null;
  nickname?: string | null;
  sex: Sex;
  birthYear?: number | null;
  isLiving: boolean;
  passedYear?: number | null;
  memorialNote?: string | null;
  status: RecordStatus;
}

/** Una pareja. Puede tener un solo integrante conocido. Los hijos cuelgan de la unión. */
export interface Union {
  id: string;
  partnerAId: string;
  partnerBId?: string | null;
  kind: UnionKind;
  status: UnionStatus;
}

export interface ChildLink {
  unionId: string;
  personId: string;
  kind: ChildKind;
}

export interface TreeData {
  foundersUnionId: string;
  persons: Person[];
  unions: Union[];
  children: ChildLink[];
}
