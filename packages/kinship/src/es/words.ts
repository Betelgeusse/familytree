/**
 * Vocabulario de parentescos en español.
 * `sex` se usa solo para conjugar: F → femenino, M → masculino, X → forma doble ("nieto/a").
 */
import type { Sex } from '../types.js';

export type Side = 'maternal' | 'paternal' | 'neutral';

export function bySex(sex: Sex | undefined, f: string, m: string, x: string): string {
  return sex === 'F' ? f : sex === 'M' ? m : x;
}

/** Lado de la familia según el primer eslabón del camino (la mamá o el papá). */
export function sideFromParent(parentSex: Sex): Side {
  return parentSex === 'F' ? 'maternal' : parentSex === 'M' ? 'paternal' : 'neutral';
}

/** Femenino plural solo si todas son mujeres; si no, masculino genérico. */
export function pluralGender(sexes: Sex[]): 'F' | 'M' {
  return sexes.length > 0 && sexes.every((s) => s === 'F') ? 'F' : 'M';
}

function gendered(stem: string, sex: Sex | undefined): string {
  return stem + bySex(sex, 'a', 'o', 'o/a');
}

/** Ordinales para "cuarto abuelo" en adelante (n ≥ 4; antes hay palabra propia). */
const ORDINAL_STEMS: Record<number, string> = {
  4: 'cuart',
  5: 'quint',
  6: 'sext',
  7: 'séptim',
  8: 'octav',
  9: 'noven',
  10: 'décim',
};

function ordinal(n: number, gender: Sex | undefined, plural = false): string {
  const stem = ORDINAL_STEMS[n];
  if (!stem) return plural || gender !== 'X' ? `${n}.${gender === 'F' ? 'ª' : 'º'}` : `${n}.º/ª`;
  if (plural) return stem + (gender === 'F' ? 'as' : 'os');
  return gendered(stem, gender);
}

export function parentNoun(sex: Sex | undefined): string {
  return bySex(sex, 'mamá', 'papá', 'mamá o papá');
}

/**
 * Ancestro a `distance` generaciones (1 = mamá/papá, 2 = abuela/o, 3 = bisabuela/o,
 * 4 = tatarabuela/o, 5 = cuarta abuela/cuarto abuelo, …).
 */
export function ancestorNoun(distance: number, sex: Sex | undefined): string {
  switch (distance) {
    case 1:
      return parentNoun(sex);
    case 2:
      return gendered('abuel', sex);
    case 3:
      return gendered('bisabuel', sex);
    case 4:
      return gendered('tatarabuel', sex);
    default:
      return `${ordinal(distance - 1, sex)} ${gendered('abuel', sex)}`;
  }
}

/** Plural para una pareja de ancestros: papás, abuelos, bisabuelos, … */
export function ancestorsNoun(distance: number, sexes: Sex[]): string {
  const g = pluralGender(sexes);
  const end = g === 'F' ? 'as' : 'os';
  switch (distance) {
    case 1:
      return g === 'F' ? 'mamás' : 'papás';
    case 2:
      return `abuel${end}`;
    case 3:
      return `bisabuel${end}`;
    case 4:
      return `tatarabuel${end}`;
    default:
      return `${ordinal(distance - 1, g, true)} abuel${end}`;
  }
}

/** Cómo queda registrado alguien según su generación: hija/o, nieta/o, bisnieta/o, … */
export function descendantNoun(generation: number, sex?: Sex): string {
  switch (generation) {
    case 1:
      return gendered('hij', sex);
    case 2:
      return gendered('niet', sex);
    case 3:
      return gendered('bisniet', sex);
    case 4:
      return gendered('tataraniet', sex);
    default:
      return `descendiente de ${generation}.ª generación`;
  }
}

export function siblingNoun(sex: Sex | undefined): string {
  return gendered('herman', sex);
}

export function siblingsNoun(sexes: Sex[]): string {
  return pluralGender(sexes) === 'F' ? 'hermanas' : 'hermanos';
}

export function unclesNoun(sexes: Sex[]): string {
  return pluralGender(sexes) === 'F' ? 'tías' : 'tíos';
}

export function childrenNoun(sexes: Sex[]): string {
  return pluralGender(sexes) === 'F' ? 'hijas' : 'hijos';
}

/** materna, paternos, … (concuerda con el sustantivo). Vacío para el lado neutral. */
export function sideAdjective(side: Side, gender: Sex | undefined, plural: boolean): string {
  if (side === 'neutral') return '';
  const stem = side === 'maternal' ? 'matern' : 'patern';
  if (plural) return stem + (gender === 'F' ? 'as' : 'os');
  return gendered(stem, gender);
}

export function article(gender: Sex | undefined, plural: boolean): string {
  if (plural) return gender === 'F' ? 'las' : 'los';
  return bySex(gender, 'la', 'el', 'el/la');
}

/** Verbo ser: es / son / fue / fueron. */
export function ser(plural: boolean, past: boolean): string {
  if (past) return plural ? 'fueron' : 'fue';
  return plural ? 'son' : 'es';
}

/** "y" cambia a "e" ante palabras que empiezan con sonido /i/ (Isabel, Hilda), pero no ante "hie-"/"hia-". */
export function conjunctionBefore(word: string): 'y' | 'e' {
  const w = word.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  if (/^hi[aeiou]/.test(w)) return 'y';
  if (/^h?i/.test(w)) return 'e';
  return 'y';
}

export function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase('es') + text.slice(1);
}
