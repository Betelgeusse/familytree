import type { ChildLink, Person, Sex, TreeData, Union } from '../src/index.js';

type P = Partial<Person> & { id: string; givenNames: string; sex: Sex };

export function person(p: P): Person {
  return { isLiving: true, status: 'confirmed', ...p };
}

export function union(id: string, a: string, b?: string, extra: Partial<Union> = {}): Union {
  return { id, partnerAId: a, partnerBId: b ?? null, kind: 'married', status: 'together', ...extra };
}

export function child(unionId: string, personId: string, kind: ChildLink['kind'] = 'biological'): ChildLink {
  return { unionId, personId, kind };
}

/**
 * Familia Martínez López:
 *
 *   José Martínez 🕯️1990 ═ Rosa López 🕯️1998                       (u0, fundadores)
 *   ├─ María Martínez López (F, 1960) ═ Carlos Ruiz (in-law)          (u1)
 *   │   ├─ Ana Ruiz Martínez (F, 1985) ═ Tomás Gil                    (u3)
 *   │   │   └─ Sofía Gil Ruiz (F, 2005)                               (u4, sin pareja registrada)
 *   │   │       └─ Mateo Gil (M, 2025)
 *   │   ├─ Luis Ruiz Martínez (M, 1988)
 *   │   └─ Raúl Ruiz Martínez (M, pendiente)
 *   ├─ Juan Martínez López (M, 1962) ═ Elena Díaz                     (u2)
 *   │   └─ María Martínez Díaz (F, 1990)  ← homónima de su tía
 *   ├─ Pedro Martínez López (M, 1964, 🕯️2010)
 *   └─ Isabel Martínez López (F, 1967)
 *
 *   Carlos Ruiz ═ Laura Pérez (u5) → Diego Ruiz Pérez: no desciende de los fundadores.
 *   Rechazada: "Impostora" como hija de u0.
 */
export function martinezLopez(): TreeData {
  return {
    foundersUnionId: 'u0',
    persons: [
      person({ id: 'jose', givenNames: 'José', surname1: 'Martínez', sex: 'M', isLiving: false, passedYear: 1990, birthYear: 1930 }),
      person({ id: 'rosa', givenNames: 'Rosa', surname1: 'López', sex: 'F', isLiving: false, passedYear: 1998, birthYear: 1934 }),
      person({ id: 'maria', givenNames: 'María', surname1: 'Martínez', surname2: 'López', sex: 'F', birthYear: 1960 }),
      person({ id: 'juan', givenNames: 'Juan', surname1: 'Martínez', surname2: 'López', sex: 'M', birthYear: 1962 }),
      person({ id: 'pedro', givenNames: 'Pedro', surname1: 'Martínez', surname2: 'López', sex: 'M', birthYear: 1964, isLiving: false, passedYear: 2010 }),
      person({ id: 'isabel', givenNames: 'Isabel', surname1: 'Martínez', surname2: 'López', sex: 'F', birthYear: 1967 }),
      person({ id: 'carlos', givenNames: 'Carlos', surname1: 'Ruiz', sex: 'M', birthYear: 1958 }),
      person({ id: 'elena', givenNames: 'Elena', surname1: 'Díaz', sex: 'F' }),
      person({ id: 'ana', givenNames: 'Ana', surname1: 'Ruiz', surname2: 'Martínez', sex: 'F', birthYear: 1985 }),
      person({ id: 'luis', givenNames: 'Luis', surname1: 'Ruiz', surname2: 'Martínez', sex: 'M', birthYear: 1988 }),
      person({ id: 'raul', givenNames: 'Raúl', surname1: 'Ruiz', surname2: 'Martínez', sex: 'M', status: 'pending' }),
      person({ id: 'mariaD', givenNames: 'María', surname1: 'Martínez', surname2: 'Díaz', sex: 'F', birthYear: 1990 }),
      person({ id: 'tomas', givenNames: 'Tomás', surname1: 'Gil', sex: 'M' }),
      person({ id: 'sofia', givenNames: 'Sofía', surname1: 'Gil', surname2: 'Ruiz', sex: 'F', birthYear: 2005 }),
      person({ id: 'mateo', givenNames: 'Mateo', surname1: 'Gil', sex: 'M', birthYear: 2025 }),
      person({ id: 'laura', givenNames: 'Laura', surname1: 'Pérez', sex: 'F' }),
      person({ id: 'diego', givenNames: 'Diego', surname1: 'Ruiz', surname2: 'Pérez', sex: 'M' }),
      person({ id: 'impostora', givenNames: 'Impostora', sex: 'F', status: 'rejected' }),
    ],
    unions: [
      union('u0', 'jose', 'rosa', { status: 'widowed' }),
      union('u1', 'maria', 'carlos'),
      union('u2', 'juan', 'elena'),
      union('u3', 'ana', 'tomas'),
      union('u4', 'sofia'),
      union('u5', 'carlos', 'laura'),
    ],
    children: [
      child('u0', 'maria'),
      child('u0', 'juan'),
      child('u0', 'pedro'),
      child('u0', 'isabel'),
      child('u0', 'impostora'),
      child('u1', 'ana'),
      child('u1', 'luis'),
      child('u1', 'raul'),
      child('u2', 'mariaD'),
      child('u3', 'sofia'),
      child('u4', 'mateo'),
      child('u5', 'diego'),
    ],
  };
}
