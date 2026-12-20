import { describe, expect, it } from 'vitest';
import { validateTree } from '../src/index.js';
import { child, martinezLopez, person, union } from './fixtures.js';

describe('validateTree', () => {
  it('el árbol de ejemplo solo avisa de los nodos desconectados', () => {
    const issues = validateTree(martinezLopez());
    expect(issues.map((i) => [i.code, i.ids[0]])).toEqual([
      ['disconnected_person', 'laura'],
      ['disconnected_person', 'diego'],
    ]);
  });

  it('detecta ciclos', () => {
    const data = martinezLopez();
    data.unions.push(union('u9', 'mateo'));
    data.children.push(child('u9', 'jose'));
    const issues = validateTree(data);
    expect(issues.some((i) => i.code === 'cycle')).toBe(true);
  });

  it('detecta referencias rotas e ids repetidos', () => {
    const data = martinezLopez();
    data.persons.push(person({ id: 'ana', givenNames: 'Otra Ana', sex: 'F' }));
    data.unions.push(union('u9', 'fantasma'));
    data.children.push(child('u404', 'ana'), child('u1', 'maria'));
    const codes = validateTree(data).map((i) => i.code);
    expect(codes).toEqual(expect.arrayContaining(['duplicate_id', 'union_partner_missing', 'child_link_broken', 'child_is_partner']));
  });

  it('avisa si alguien tiene dos uniones biológicas', () => {
    const data = martinezLopez();
    data.children.push(child('u2', 'ana'));
    expect(validateTree(data).some((i) => i.code === 'multiple_birth_parents')).toBe(true);
  });

  it('exige unión fundadora', () => {
    expect(validateTree({ ...martinezLopez(), foundersUnionId: 'x' }).map((i) => i.code)).toContain('founders_union_missing');
  });
});
