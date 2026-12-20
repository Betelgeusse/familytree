import { describe, expect, it } from 'vitest';
import { FamilyGraph, KinshipError } from '../src/index.js';
import { child, martinezLopez, person, union } from './fixtures.js';

const g = new FamilyGraph(martinezLopez());

describe('FamilyGraph', () => {
  it('calcula generaciones desde los fundadores', () => {
    expect(g.generationOf('jose')).toBe(0);
    expect(g.generationOf('rosa')).toBe(0);
    expect(g.generationOf('maria')).toBe(1);
    expect(g.generationOf('ana')).toBe(2);
    expect(g.generationOf('sofia')).toBe(3);
    expect(g.generationOf('mateo')).toBe(4);
  });

  it('las parejas que entran heredan la generación de su pareja', () => {
    expect(g.generationOf('carlos')).toBe(1);
    expect(g.generationOf('tomas')).toBe(2);
    expect(g.isInLaw('carlos')).toBe(true);
    expect(g.isBlood('carlos')).toBe(false);
  });

  it('quien no desciende de los fundadores no tiene generación', () => {
    expect(g.generationOf('diego')).toBeNull();
    // Laura es pareja de Carlos, quien entró por matrimonio: no es pareja de un descendiente.
    expect(g.generationOf('laura')).toBeNull();
    expect(g.branchOf('diego')).toBeUndefined();
  });

  it('ignora a los rechazados por completo', () => {
    expect(g.person('impostora')).toBeUndefined();
    expect(g.childrenOf('u0').map((p) => p.id)).not.toContain('impostora');
  });

  it('asigna la rama según el hijo de los fundadores', () => {
    expect(g.branchOf('jose')).toBeNull();
    expect(g.branchOf('maria')).toBe('maria');
    expect(g.branchOf('mateo')).toBe('maria');
    expect(g.branchOf('carlos')).toBe('maria');
    expect(g.branchOf('mariaD')).toBe('juan');
  });

  it('asciende por sangre hasta la generación 1', () => {
    const { line, topUnion } = g.ascend('mateo');
    expect(line.map((p) => p.id)).toEqual(['mateo', 'sofia', 'ana', 'maria']);
    expect(topUnion.id).toBe('u0');
  });

  it('no asciende desde fundadores ni parejas', () => {
    expect(() => g.ascend('jose')).toThrow(KinshipError);
    expect(() => g.ascend('carlos')).toThrow(KinshipError);
  });

  it('distingue medios hermanos por unión', () => {
    // José tuvo otra pareja: Lupe. Su hijo es medio hermano de María.
    const data = martinezLopez();
    data.persons.push(person({ id: 'lupe', givenNames: 'Lupe', sex: 'F' }), person({ id: 'beto', givenNames: 'Beto', sex: 'M' }));
    data.unions.push(union('u9', 'jose', 'lupe'));
    data.children.push(child('u9', 'beto'));
    const g2 = new FamilyGraph(data);
    expect(g2.generationOf('beto')).toBe(1);
    expect(g2.branchOf('beto')).toBe('beto');
    expect(g2.siblingsOf('maria').map((p) => p.id)).not.toContain('beto');
    expect(g2.ascend('beto').topUnion.id).toBe('u9');
  });

  it('usa la generación mínima en matrimonios entre parientes', () => {
    // Luis (gen 2) se casa con María Martínez Díaz (gen 2); su hija queda en gen 3.
    const data = martinezLopez();
    data.persons.push(person({ id: 'nina', givenNames: 'Nina', sex: 'F' }));
    data.unions.push(union('u9', 'luis', 'mariaD'));
    data.children.push(child('u9', 'nina'));
    const g2 = new FamilyGraph(data);
    expect(g2.generationOf('nina')).toBe(3);
    expect(g2.isInLaw('mariaD')).toBe(false);
  });

  it('exige unión fundadora', () => {
    expect(() => new FamilyGraph({ ...martinezLopez(), foundersUnionId: 'nope' })).toThrow(
      expect.objectContaining({ code: 'founders_union_missing' }),
    );
  });

  it('extend agrega nodos sin modificar el original', () => {
    const g2 = g.extend({ persons: [person({ id: 'x', givenNames: 'X', sex: 'M' })], children: [child('u2', 'x')] });
    expect(g2.generationOf('x')).toBe(2);
    expect(g.person('x')).toBeUndefined();
  });
});
