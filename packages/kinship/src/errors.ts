export type KinshipErrorCode =
  /** No existe la persona (o fue rechazada). */
  | 'person_not_found'
  /** No existe la unión. */
  | 'union_not_found'
  /** El árbol no tiene unión fundadora válida. */
  | 'founders_union_missing'
  /** La persona tiene varias parejas y hay que elegir de qué unión cuelga el hijo. */
  | 'ambiguous_union'
  /** La unión indicada no pertenece a la persona. */
  | 'union_not_of_person'
  /** La persona o unión no está conectada por sangre con los fundadores. */
  | 'not_in_family';

export class KinshipError extends Error {
  constructor(
    readonly code: KinshipErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'KinshipError';
  }
}
