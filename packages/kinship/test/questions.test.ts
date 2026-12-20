import { describe, expect, it } from 'vitest';
import {
  BRANCH_MISMATCH_MESSAGE,
  FORBIDDEN_WORDS,
  FamilyGraph,
  KinshipError,
  evaluateAnswers,
  planVerification,
  toMarkdown,
  toPlainText,
  type Anchor,
  type QuestionOptions,
} from '../src/index.js';
import { child, martinezLopez, person, union } from './fixtures.js';

const g = new FamilyGraph(martinezLopez());

function plan(anchor: Anchor, options?: QuestionOptions) {
  const p = planVerification(g, anchor, options);
  return {
    ...p,
    position: toMarkdown(p.position),
    texts: p.questions.map((q) => toMarkdown(q.text)),
    ids: p.questions.map((q) => q.id),
  };
}

describe('descendiente directo', () => {
  it('nieto por línea materna (ejemplo del SPEC)', () => {
    const p = plan({ kind: 'child-of', parentId: 'maria' });
    expect(p.placement.generation).toBe(2);
    expect(p.placement.branchId).toBe('maria');
    expect(p.position).toBe('Te registrarás como **nieto/a** de **José y Rosa**, por la rama de tu mamá, **María**.');
    expect(p.texts).toEqual([
      '¿Tu mamá es **María Martínez López**?',
      '¿Y tu papá es **Carlos Ruiz**?',
      '¿Entre tus tíos por parte de tu mamá están **Juan**, **Pedro** 🕯️ e **Isabel**?',
      '¿Tus abuelos maternos fueron **José Martínez** 🕯️ y **Rosa López** 🕯️?',
    ]);
    expect(p.moderation).toBe('auto');
  });

  it('conjuga según el sexo de quien se registra', () => {
    expect(plan({ kind: 'child-of', parentId: 'maria' }, { subjectSex: 'F' }).position).toContain('**nieta**');
    expect(plan({ kind: 'child-of', parentId: 'maria' }, { subjectSex: 'M' }).position).toContain('**nieto**');
  });

  it('elegir al papá que entró a la familia sigue la rama de la mamá', () => {
    const p = plan({ kind: 'child-of', parentId: 'carlos', unionId: 'u1' });
    expect(p.position).toContain('por la rama de tu mamá, **María**');
    expect(p.ids).toContain('parent');
  });

  it('pide elegir la unión cuando el papá/mamá tiene varias parejas', () => {
    try {
      planVerification(g, { kind: 'child-of', parentId: 'carlos' });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(KinshipError);
      expect((e as KinshipError).code).toBe('ambiguous_union');
      expect((e as KinshipError).details?.options).toHaveLength(2);
    }
  });

  it('rechaza una unión que no conecta con los fundadores', () => {
    expect(() => planVerification(g, { kind: 'child-of', parentId: 'carlos', unionId: 'u5' })).toThrow(
      expect.objectContaining({ code: 'not_in_family' }),
    );
    expect(() => planVerification(g, { kind: 'child-of', parentId: 'carlos', unionId: 'u3' })).toThrow(
      expect.objectContaining({ code: 'union_not_of_person' }),
    );
  });

  it('4.ª generación: prioriza papá/mamá, abuela y fundadores; limita a 4', () => {
    const p = plan({ kind: 'child-of', parentId: 'sofia' }, { subjectSex: 'M' });
    expect(p.placement.generation).toBe(4);
    expect(p.position).toContain('**tataranieto**');
    expect(p.ids).toEqual(['parent', 'siblings', 'ancestor-2', 'top-couple']);
    expect(p.texts).toContain('¿Tu abuela materna es **Ana Ruiz Martínez**?');
    expect(p.texts).toContain('¿Tus tatarabuelos maternos fueron **José Martínez** 🕯️ y **Rosa López** 🕯️?');
    expect(p.texts).toContain('¿Eres hermano de **Mateo Gil**?');
  });

  it('hijo de los fundadores: sin pregunta duplicada de la pareja de arriba', () => {
    const p = plan({ kind: 'child-of', parentId: 'rosa' }, { subjectSex: 'F' });
    expect(p.placement.generation).toBe(1);
    expect(p.placement.branchId).toBeNull();
    expect(p.position).toBe('Te registrarás como **hija** de **José y Rosa**.');
    expect(p.ids).toEqual(['parent', 'other-parent', 'siblings']);
    expect(p.texts[0]).toBe('¿Tu mamá fue **Rosa López** 🕯️, quien nos dejó en 1998?');
  });

  it('papá/mamá sin pareja registrada', () => {
    const p = plan({ kind: 'child-of', parentId: 'pedro' });
    expect(p.ids).toEqual(['parent', 'uncles', 'top-couple']);
    expect(p.texts[0]).toBe('¿Tu papá fue **Pedro Martínez López** 🕯️, quien nos dejó en 2010?');
    expect(p.texts[2]).toContain('abuelos paternos');
  });

  it('nunca usa registros pendientes como hechos', () => {
    const p = plan({ kind: 'claim', personId: 'ana' });
    const people = p.questions.flatMap((q) => q.personIds);
    expect(people).not.toContain('raul');
  });
});

describe('papá/mamá faltante', () => {
  it('verifica sobre el abuelo/a que sí existe y siempre va a revisión', () => {
    const p = plan({
      kind: 'child-of-new-parent',
      grandparentId: 'juan',
      newParent: { givenNames: 'Lucía', sex: 'F' },
    });
    expect(p.placement.generation).toBe(3);
    expect(p.position).toBe(
      'Agregarás a tu mamá, **Lucía**, como hija de **Juan Martínez López** y **Elena Díaz**. Tú quedarás como **bisnieto/a** de **José y Rosa**.',
    );
    expect(p.texts).toEqual([
      '¿Entre tus tías por parte de tu mamá está **María Martínez Díaz**?',
      '¿Tu abuelo materno es **Juan Martínez López**?',
      '¿Tus bisabuelos maternos fueron **José Martínez** 🕯️ y **Rosa López** 🕯️?',
    ]);
    expect(p.moderation).toBe('review');
  });

  it('funciona aunque el abuelo/a no tenga pareja registrada', () => {
    const p = plan({
      kind: 'child-of-new-parent',
      grandparentId: 'isabel',
      newParent: { givenNames: 'Iván', sex: 'M' },
    });
    expect(p.position).toContain('Agregarás a tu papá, **Iván**, como hijo de **Isabel Martínez López**.');
    expect(p.texts[0]).toBe('¿Tu abuela paterna es **Isabel Martínez López**?');
  });
});

describe('pareja de un descendiente', () => {
  it('pregunta sobre el linaje de la pareja, en tercera persona', () => {
    const p = plan({ kind: 'partner-of', personId: 'ana' });
    expect(p.position).toBe(
      'Te registrarás como pareja de **Ana Ruiz Martínez**, nieta de **José y Rosa**, por la rama de su mamá, **María**.',
    );
    expect(p.texts).toEqual([
      '¿La mamá de Ana es **María Martínez López**?',
      '¿Ana es hermana de **Luis Ruiz Martínez**?',
      '¿Entre los tíos de Ana por parte de su mamá están **Juan**, **Pedro** 🕯️ e **Isabel**?',
      '¿Los abuelos maternos de Ana fueron **José Martínez** 🕯️ y **Rosa López** 🕯️?',
    ]);
    expect(p.moderation).toBe('review');
  });

  it('no permite unirse a alguien que no desciende de los fundadores', () => {
    expect(() => planVerification(g, { kind: 'partner-of', personId: 'carlos' })).toThrow(
      expect.objectContaining({ code: 'not_in_family' }),
    );
  });
});

describe('reclamar un nodo ("este soy yo")', () => {
  it('descendiente', () => {
    const p = plan({ kind: 'claim', personId: 'ana' });
    expect(p.position).toBe(
      'Confirmarás que eres **Ana Ruiz Martínez**, nieta de **José y Rosa**, por la rama de tu mamá, **María**.',
    );
    expect(p.moderation).toBe('auto');
  });

  it('alguien que entró como pareja', () => {
    const p = plan({ kind: 'claim', personId: 'carlos' });
    expect(p.position).toBe(
      'Confirmarás que eres **Carlos Ruiz**, pareja de **María Martínez López**, hija de **José y Rosa**.',
    );
    expect(p.texts[0]).toBe('¿Tu pareja es **María Martínez López**?');
    expect(p.texts).toContain('¿María es hermana de **Juan**, **Pedro** 🕯️ e **Isabel**?');
    expect(p.moderation).toBe('review');
  });

  it('fundador', () => {
    const p = plan({ kind: 'claim', personId: 'jose' });
    expect(p.placement.role).toBe('founder');
    expect(p.texts).toEqual([
      '¿Tu pareja fue **Rosa López** 🕯️, quien nos dejó en 1998?',
      '¿Entre tus hijos están **María**, **Juan** y **Pedro** 🕯️?',
    ]);
  });
});

describe('sexo X y lado neutral', () => {
  const data = martinezLopez();
  data.persons.push(
    person({ id: 'alex', givenNames: 'Alex', surname1: 'Martínez', surname2: 'López', sex: 'X', birthYear: 1970 }),
    person({ id: 'sam', givenNames: 'Sam', surname1: 'Martínez', sex: 'X', birthYear: 1995 }),
  );
  data.unions.push(union('u9', 'alex'));
  data.children.push(child('u0', 'alex'), child('u9', 'sam'));
  const gx = new FamilyGraph(data);

  it('usa el nombre en lugar de "mamá/papá" para indicar el lado', () => {
    const p = planVerification(gx, { kind: 'child-of', parentId: 'alex' });
    expect(toMarkdown(p.position)).toBe('Te registrarás como **nieto/a** de **José y Rosa**, por la rama de **Alex**.');
    const texts = p.questions.map((q) => toMarkdown(q.text));
    expect(texts).toContain('¿Tu mamá o papá es **Alex Martínez López**?');
    expect(texts).toContain('¿Tus abuelos por parte de Alex fueron **José Martínez** 🕯️ y **Rosa López** 🕯️?');
    expect(texts.some((t) => t.startsWith('¿Entre tus tíos por parte de Alex están'))).toBe(true);
    expect(texts).toContain('¿Eres hermano/a de **Sam Martínez**?');
  });
});

describe('respuestas', () => {
  const p = planVerification(g, { kind: 'child-of', parentId: 'maria' });
  const allYes = Object.fromEntries(p.questions.map((q) => [q.id, true]));

  it('todas "Sí" pasa', () => {
    expect(evaluateAnswers(p.questions, allYes)).toEqual({ passed: true });
  });

  it('cualquier "No" detiene con mensaje amable', () => {
    const r = evaluateAnswers(p.questions, { ...allYes, uncles: false });
    expect(r).toEqual({ passed: false, reason: 'mismatch', questionId: 'uncles', message: BRANCH_MISMATCH_MESSAGE });
  });

  it('respuestas incompletas no pasan', () => {
    const r = evaluateAnswers(p.questions, { parent: true });
    expect(r.passed).toBe(false);
    if (!r.passed) expect(r.reason).toBe('missing');
  });
});

describe('opciones', () => {
  it('respeta el símbolo de memoria del árbol', () => {
    const dove = plan({ kind: 'child-of', parentId: 'maria' }, { symbol: 'dove' });
    expect(dove.texts.join(' ')).toContain('🕊️');
    const none = plan({ kind: 'child-of', parentId: 'maria' }, { symbol: 'none' });
    expect(none.texts[3]).toBe('¿Tus abuelos maternos fueron **José Martínez** y **Rosa López**?');
  });

  it('respeta el máximo de preguntas', () => {
    expect(plan({ kind: 'child-of', parentId: 'maria' }, { maxQuestions: 2 }).ids).toEqual(['parent', 'uncles']);
  });

  it('sin la pregunta de papá/mamá, "Y tu papá…" no empieza con "Y"', () => {
    const data = martinezLopez();
    data.persons.find((p) => p.id === 'maria')!.status = 'pending';
    const p = planVerification(new FamilyGraph(data), { kind: 'claim', personId: 'ana' });
    expect(toPlainText(p.questions.find((q) => q.id === 'other-parent')!.text)).toBe('¿Tu papá es Carlos Ruiz?');
  });
});

describe('empatía', () => {
  it('ningún texto generado usa palabras prohibidas', () => {
    const anchors: Anchor[] = [
      { kind: 'child-of', parentId: 'maria' },
      { kind: 'child-of', parentId: 'pedro' },
      { kind: 'child-of', parentId: 'rosa' },
      { kind: 'child-of', parentId: 'sofia' },
      { kind: 'claim', personId: 'jose' },
      { kind: 'claim', personId: 'carlos' },
      { kind: 'partner-of', personId: 'ana' },
      { kind: 'partner-of', personId: 'rosa' },
      { kind: 'child-of-new-parent', grandparentId: 'juan', newParent: { givenNames: 'Lucía', sex: 'F' } },
    ];
    for (const anchor of anchors) {
      const p = planVerification(g, anchor);
      const all = [p.position, ...p.questions.map((q) => q.text)].map(toPlainText).join('\n').toLowerCase();
      for (const word of FORBIDDEN_WORDS) expect(all).not.toContain(word);
    }
  });
});
