import { describe, expect, it } from 'vitest';
import {
  FamilyGraph,
  canRsvp,
  findPossibleDuplicates,
  foundersTribute,
  fullName,
  memorialLine,
  nameSimilarity,
  normalizeName,
  searchPersons,
  yearsLabel,
} from '../src/index.js';
import { martinezLopez } from './fixtures.js';

const g = new FamilyGraph(martinezLopez());

describe('nombres', () => {
  it('normaliza acentos, mayúsculas y espacios', () => {
    expect(normalizeName('  José   Ñúñez-López ')).toBe('jose nunez lopez');
  });

  it('similitud tolerante a acentos', () => {
    expect(nameSimilarity('María Martínez', 'maria martinez')).toBe(1);
    expect(nameSimilarity('María Martínez López', 'Mario Martinez Lopez')).toBeGreaterThan(0.8);
    expect(nameSimilarity('Ana Ruiz', 'Pedro Gómez')).toBeLessThan(0.3);
  });

  it('busca por prefijos, sin acentos', () => {
    const r = searchPersons(g, 'maria mart');
    expect(r.map((x) => x.person.id)).toEqual(['maria', 'mariaD']);
    expect(searchPersons(g, 'sofi')[0]!.person.id).toBe('sofia');
    expect(searchPersons(g, '')).toEqual([]);
  });

  it('detecta posibles duplicados, primero los de la misma familia', () => {
    const d = findPossibleDuplicates(g, { givenNames: 'Maria', surname1: 'Martinez' }, { parentUnionId: 'u2' });
    expect(d[0]!.person.id).toBe('mariaD');
    expect(d[0]!.sameParents).toBe(true);
    expect(d.map((x) => x.person.id)).toContain('maria');
  });

  it('un hermano con el mismo nombre de pila cuenta como posible duplicado', () => {
    const d = findPossibleDuplicates(g, { givenNames: 'Luís', surname1: 'Ruis' }, { parentUnionId: 'u1' });
    expect(d.map((x) => x.person.id)).toContain('luis');
  });

  it('nombre completo', () => {
    expect(fullName({ givenNames: 'Ana', surname1: 'Ruiz', surname2: null })).toBe('Ana Ruiz');
  });
});

describe('memoria', () => {
  it('lenguaje cálido', () => {
    expect(memorialLine(g.requirePerson('rosa'))).toBe('Nos dejó en 1998');
    expect(memorialLine({ ...g.requirePerson('rosa'), passedYear: null })).toBe('Siempre presente');
    expect(memorialLine(g.requirePerson('ana'))).toBe('');
    expect(yearsLabel(g.requirePerson('rosa'))).toBe('1934 – 1998');
    expect(yearsLabel(g.requirePerson('ana'))).toBe('n. 1985');
  });

  it('nunca pide RSVP a quien ya partió', () => {
    expect(canRsvp(g.requirePerson('pedro'))).toBe(false);
    expect(canRsvp(g.requirePerson('ana'))).toBe(true);
  });

  it('homenaje a los fundadores cuenta solo a la familia confirmada', () => {
    // 18 personas − 1 rechazada − 1 pendiente − Laura y Diego (no conectados con los fundadores)
    expect(foundersTribute(g)).toBe('José y Rosa — Aquí empezó todo. Su familia sigue creciendo: 14 personas y contando.');
  });
});
