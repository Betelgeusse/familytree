import { describe, expect, it } from 'vitest';
import { es } from '../src/index.js';

describe('vocabulario', () => {
  it('ancestros', () => {
    expect(es.ancestorNoun(1, 'F')).toBe('mamá');
    expect(es.ancestorNoun(2, 'M')).toBe('abuelo');
    expect(es.ancestorNoun(3, 'F')).toBe('bisabuela');
    expect(es.ancestorNoun(4, 'X')).toBe('tatarabuelo/a');
    expect(es.ancestorNoun(5, 'F')).toBe('cuarta abuela');
    expect(es.ancestorNoun(6, 'M')).toBe('quinto abuelo');
    expect(es.ancestorNoun(15, 'M')).toBe('14.º abuelo');
    expect(es.ancestorsNoun(5, ['M', 'F'])).toBe('cuartos abuelos');
    expect(es.ancestorsNoun(2, ['F', 'F'])).toBe('abuelas');
  });

  it('descendientes', () => {
    expect(es.descendantNoun(1, 'F')).toBe('hija');
    expect(es.descendantNoun(3)).toBe('bisnieto/a');
    expect(es.descendantNoun(4, 'M')).toBe('tataranieto');
    expect(es.descendantNoun(5, 'F')).toBe('descendiente de 5.ª generación');
  });

  it('adjetivo de lado concuerda en género y número', () => {
    expect(es.sideAdjective('maternal', 'F', false)).toBe('materna');
    expect(es.sideAdjective('paternal', 'M', true)).toBe('paternos');
    expect(es.sideAdjective('maternal', 'F', true)).toBe('maternas');
    expect(es.sideAdjective('neutral', 'F', false)).toBe('');
  });

  it('"y" se vuelve "e" ante sonido /i/', () => {
    expect(es.conjunctionBefore('Isabel')).toBe('e');
    expect(es.conjunctionBefore('Íñigo')).toBe('e');
    expect(es.conjunctionBefore('Hilda')).toBe('e');
    expect(es.conjunctionBefore('Hierro')).toBe('y');
    expect(es.conjunctionBefore('Yolanda')).toBe('y');
    expect(es.conjunctionBefore('Rosa')).toBe('y');
  });
});
