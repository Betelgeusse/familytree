/**
 * Lenguaje para quienes ya no están (SPEC §5).
 * Nunca "muerto", "fallecido", "difunto"; sí "En memoria", "Nos dejó en 1998", "Siempre presente".
 */
import type { FamilyGraph } from './graph.js';
import { shortName } from './names.js';
import { conjunctionBefore } from './es/words.js';
import type { MemorialSymbol, Person } from './types.js';

export const MEMORIAL_SYMBOLS: Record<MemorialSymbol, string> = {
  candle: '🕯️',
  dove: '🕊️',
  flower: '✿',
  none: '',
};

/** Palabras que la app nunca debe mostrar. Útil para pruebas y para revisar textos. */
export const FORBIDDEN_WORDS = ['muerto', 'muerta', 'fallecido', 'fallecida', 'difunto', 'difunta', 'inactivo', 'inactiva'];

/** " 🕯️" si la persona ya partió (con espacio inicial), o "" si vive o el símbolo es "none". */
export function memorialMark(person: Person, symbol: MemorialSymbol = 'candle'): string {
  if (person.isLiving) return '';
  const s = MEMORIAL_SYMBOLS[symbol];
  return s ? ` ${s}` : '';
}

/** "Nos dejó en 1998" o "Siempre presente". Vacío para personas vivas. */
export function memorialLine(person: Person): string {
  if (person.isLiving) return '';
  return person.passedYear ? `Nos dejó en ${person.passedYear}` : 'Siempre presente';
}

/** Cláusula para cerrar una pregunta: "quien nos dejó en 1998" / "a quien recordamos con cariño". */
export function memorialClause(person: Person): string {
  if (person.isLiving) return '';
  return person.passedYear ? `quien nos dejó en ${person.passedYear}` : 'a quien recordamos con cariño';
}

/** Años para una tarjeta: "n. 1985", "1932 – 1998", "Partió en 2015". */
export function yearsLabel(person: Person): string {
  if (person.isLiving) return person.birthYear ? `n. ${person.birthYear}` : '';
  if (person.birthYear && person.passedYear) return `${person.birthYear} – ${person.passedYear}`;
  if (person.passedYear) return `Partió en ${person.passedYear}`;
  return '';
}

/** Solo las personas vivas confirman asistencia; jamás se le pide RSVP a quien ya partió. */
export function canRsvp(person: Person): boolean {
  return person.isLiving;
}

/**
 * Texto al enfocar a los fundadores, p. ej.
 * "José y Rosa — Aquí empezó todo. Su familia sigue creciendo: 87 personas y contando."
 */
export function foundersTribute(graph: FamilyGraph): string {
  const founders = graph.founders;
  const names = founders.map(shortName);
  const title =
    names.length === 2 ? `${names[0]} ${conjunctionBefore(names[1]!)} ${names[1]}` : (names[0] ?? '');
  const count = graph.persons.filter((p) => p.status === 'confirmed' && graph.generationOf(p.id) !== null).length;
  const people = count === 1 ? '1 persona' : `${count} personas`;
  return `${title} — Aquí empezó todo. Su familia sigue creciendo: ${people} y contando.`;
}
