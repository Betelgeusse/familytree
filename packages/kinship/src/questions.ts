/**
 * Preguntas de verificación (SPEC §4.3).
 *
 * Confirman con hechos del árbol que la persona se cuelga del lugar correcto,
 * sobre todo ante homónimos. Solo se usan datos confirmados (nunca registros pendientes).
 */
import {
  ancestorNoun,
  ancestorsNoun,
  article,
  capitalize,
  childrenNoun,
  conjunctionBefore,
  parentNoun,
  pluralGender,
  ser,
  siblingNoun,
  sideAdjective,
  unclesNoun,
} from './es/words.js';
import type { FamilyGraph } from './graph.js';
import { memorialClause, memorialMark } from './memorial.js';
import { byAgeThenName, fullName, shortName } from './names.js';
import { placeAnchor, positionMessage, type Anchor, type Lineage, type Placement } from './placement.js';
import { rich, strong, type RichText } from './rich-text.js';
import type { MemorialSymbol, Person, Sex } from './types.js';

export type QuestionKind =
  | 'partner'
  | 'parent'
  | 'other-parent'
  | 'siblings'
  | 'uncles'
  | 'children'
  | 'ancestor'
  | 'top-couple';

export interface VerificationQuestion {
  /** Estable dentro de un plan: 'parent', 'uncles', 'ancestor-2', 'top-couple', … */
  id: string;
  kind: QuestionKind;
  text: RichText;
  /** La respuesta que permite continuar. Siempre `true` en el MVP (sin pregunta trampa). */
  expected: boolean;
  /** Personas sobre las que trata la pregunta. */
  personIds: string[];
}

export interface QuestionOptions {
  /** Máximo de preguntas (SPEC: 3–4). Predeterminado: 4. */
  maxQuestions?: number;
  /** Máximo de nombres en una lista de tíos/hermanos/hijos. Predeterminado: 3. */
  maxNamesPerList?: number;
  /** Símbolo de memoria del árbol. Predeterminado: vela. */
  symbol?: MemorialSymbol;
  /** Sexo de quien se registra, para "hermano"/"hermana". Si se omite: "hermano/a". */
  subjectSex?: Sex;
}

export type Moderation = 'auto' | 'review';

export interface VerificationPlan {
  placement: Placement;
  position: RichText;
  questions: VerificationQuestion[];
  /**
   * Recomendación de SPEC §4.4: registro inmediato para descendientes y reclamos que pasan
   * la verificación; revisión de un admin para parejas, papás/mamás faltantes y casos con
   * muy pocos hechos verificables.
   */
  moderation: Moderation;
}

export const MIN_QUESTIONS_FOR_AUTO = 2;

export const BRANCH_MISMATCH_MESSAGE =
  'Parece que esta no es tu rama. ¿Quieres buscar de nuevo, o pedir ayuda a un administrador de la familia?';

export const MISSING_ANSWER_MESSAGE = 'Responde todas las preguntas para continuar.';

/** Resuelve el ancla, arma el mensaje de posición y las preguntas. */
export function planVerification(graph: FamilyGraph, anchor: Anchor, options: QuestionOptions = {}): VerificationPlan {
  const placement = placeAnchor(graph, anchor);
  const subjectSex = ('claimed' in placement ? placement.claimed?.sex : undefined) ?? options.subjectSex;
  const questions = buildQuestions(placement, { ...options, subjectSex });
  return {
    placement,
    position: positionMessage(placement, { subjectSex }),
    questions,
    moderation: suggestModeration(placement, questions.length),
  };
}

export function suggestModeration(placement: Placement, questionCount: number): Moderation {
  if (placement.role !== 'descendant' || placement.newParent) return 'review';
  return questionCount >= MIN_QUESTIONS_FOR_AUTO ? 'auto' : 'review';
}

export type AnswerEvaluation =
  | { passed: true }
  | { passed: false; reason: 'mismatch' | 'missing'; questionId: string; message: string };

/** Cualquier respuesta distinta a la esperada detiene el flujo con un mensaje amable. */
export function evaluateAnswers(
  questions: VerificationQuestion[],
  answers: Record<string, boolean | undefined>,
): AnswerEvaluation {
  for (const q of questions) {
    const a = answers[q.id];
    if (a === undefined) return { passed: false, reason: 'missing', questionId: q.id, message: MISSING_ANSWER_MESSAGE };
    if (a !== q.expected) return { passed: false, reason: 'mismatch', questionId: q.id, message: BRANCH_MISMATCH_MESSAGE };
  }
  return { passed: true };
}

// ------------------------------------------------------------------ construcción

/** Desde quién se habla: "tu mamá…" o "la mamá de Ana…". */
type Perspective = { kind: 'you'; sex?: Sex } | { kind: 'third'; name: string; sex: Sex };

interface Candidate {
  id: string;
  kind: QuestionKind;
  /** Menor = más importante para la verificación. */
  priority: number;
  /** Orden en que se muestran (natural para leer). */
  rank: number;
  personIds: string[];
  build: (selected: ReadonlySet<string>) => RichText;
}

interface Ctx {
  graph: FamilyGraph;
  symbol: MemorialSymbol;
  maxNames: number;
}

export function buildQuestions(placement: Placement, options: QuestionOptions = {}): VerificationQuestion[] {
  const ctx: Ctx = {
    graph: placement.graph,
    symbol: options.symbol ?? 'candle',
    maxNames: options.maxNamesPerList ?? 3,
  };
  const you: Perspective = { kind: 'you', sex: options.subjectSex };
  const candidates: Candidate[] = [];

  switch (placement.role) {
    case 'descendant':
      candidates.push(...lineageCandidates(ctx, placement.lineage, you, YOU_PRIORITIES));
      break;

    case 'partner': {
      const { partner, partnerLineage, claimed } = placement;
      const third: Perspective = { kind: 'third', name: shortName(partner), sex: partner.sex };
      if (claimed) candidates.push(partnerCandidate(ctx, you, partner));
      if (partnerLineage) candidates.push(...lineageCandidates(ctx, partnerLineage, third, THIRD_PRIORITIES));
      else candidates.push(...childrenCandidates(ctx, third, partner));
      break;
    }

    case 'founder': {
      const { claimed } = placement;
      const partner = ctx.graph.otherPartner(ctx.graph.foundersUnion, claimed.id);
      if (partner) candidates.push(partnerCandidate(ctx, you, partner));
      candidates.push(...childrenCandidates(ctx, you, claimed));
      break;
    }
  }

  const max = options.maxQuestions ?? 4;
  const chosen = [...candidates].sort((a, b) => a.priority - b.priority).slice(0, max);
  const selected = new Set(chosen.map((c) => c.id));
  return chosen
    .sort((a, b) => a.rank - b.rank)
    .map((c) => ({ id: c.id, kind: c.kind, text: c.build(selected), expected: true, personIds: c.personIds }));
}

type Priorities = Record<'parent' | 'otherParent' | 'siblings' | 'uncles' | 'grandparent' | 'topCouple' | 'ancestor', number>;

/** Para quien se registra (2.ª persona): papá/mamá → tíos → abuelo/a → fundadores (SPEC §4.3). */
const YOU_PRIORITIES: Priorities = { parent: 1, uncles: 2, grandparent: 3, topCouple: 4, otherParent: 5, siblings: 6, ancestor: 7 };

/** Sobre la pareja de quien se registra (3.ª persona): sus hermanos son lo que mejor conoce. */
const THIRD_PRIORITIES: Priorities = { parent: 1, siblings: 2, grandparent: 3, topCouple: 4, uncles: 5, otherParent: 6, ancestor: 7 };

const RANK = { partner: 0, parent: 1, otherParent: 2, siblings: 3, children: 4, uncles: 5, ancestorBase: 10 };

const confirmed = (p: Person | undefined): p is Person => !!p && p.status === 'confirmed';

function lineageCandidates(ctx: Ctx, lineage: Lineage, view: Perspective, prio: Priorities): Candidate[] {
  const { graph } = ctx;
  const out: Candidate[] = [];
  const { bloodParent, otherParent, side } = lineage;

  // Calificadores de lado: "materna" o, para sexo X, "por parte de Alex".
  const sideQualifiers = (gender: Sex, plural: boolean) =>
    side === 'neutral'
      ? { adj: '', via: ` por parte de ${shortName(bloodParent)}` }
      : { adj: sideAdjective(side, gender, plural), via: '' };

  if (confirmed(bloodParent)) {
    out.push({
      id: 'parent',
      kind: 'parent',
      priority: prio.parent,
      rank: RANK.parent,
      personIds: [bloodParent.id],
      build: () => personFact(ctx, view, parentNoun(bloodParent.sex), bloodParent.sex, '', '', bloodParent),
    });
  }

  if (confirmed(otherParent)) {
    out.push({
      id: 'other-parent',
      kind: 'other-parent',
      priority: prio.otherParent,
      rank: RANK.otherParent,
      personIds: [otherParent.id],
      build: (sel) =>
        personFact(ctx, view, parentNoun(otherParent.sex), otherParent.sex, '', '', otherParent, sel.has('parent') ? 'Y' : ''),
    });
  }

  const siblings = lineage.parentUnion
    ? pick(ctx, graph.childrenOf(lineage.parentUnion.id).filter((p) => p.id !== lineage.subjectId))
    : [];
  if (siblings.length) {
    out.push({
      id: 'siblings',
      kind: 'siblings',
      priority: prio.siblings,
      rank: RANK.siblings,
      personIds: siblings.map((p) => p.id),
      build: () => {
        const noun = siblingNoun(view.sex);
        const lead = view.kind === 'you' ? `Eres ${noun} de ` : `${view.name} es ${noun} de `;
        return rich('¿', lead, nameList(ctx, siblings), '?');
      },
    });
  }

  const uncles = graph.isFounder(bloodParent.id) ? [] : pick(ctx, graph.siblingsOf(bloodParent.id));
  if (uncles.length) {
    out.push({
      id: 'uncles',
      kind: 'uncles',
      priority: prio.uncles,
      rank: RANK.uncles,
      personIds: uncles.map((p) => p.id),
      build: () => {
        const sexes = uncles.map((p) => p.sex);
        const phrase = relPhrase(view, unclesNoun(sexes), pluralGender(sexes), true, '', viaParent(view, bloodParent));
        return rich('¿Entre ', phrase, uncles.length === 1 ? ' está ' : ' están ', nameList(ctx, uncles), '?');
      },
    });
  }

  lineage.ancestors.forEach((ancestor, i) => {
    if (!confirmed(ancestor)) return;
    const distance = i + 2;
    const { adj, via } = sideQualifiers(ancestor.sex, false);
    out.push({
      id: `ancestor-${distance}`,
      kind: 'ancestor',
      priority: distance === 2 ? prio.grandparent : prio.ancestor + distance,
      rank: RANK.ancestorBase + distance,
      personIds: [ancestor.id],
      build: () => personFact(ctx, view, ancestorNoun(distance, ancestor.sex), ancestor.sex, adj, via, ancestor),
    });
  });

  // La pareja de arriba (fundadores). Si son los papás del sujeto ya la cubren 'parent' y 'other-parent'.
  const top = graph.partnersOf(lineage.topUnion).filter(confirmed);
  if (lineage.topDistance >= 2 && top.length) {
    const d = lineage.topDistance;
    out.push({
      id: 'top-couple',
      kind: 'top-couple',
      priority: prio.topCouple,
      rank: RANK.ancestorBase + d,
      personIds: top.map((p) => p.id),
      build: () => {
        if (top.length === 1) {
          const p = top[0]!;
          const { adj, via } = sideQualifiers(p.sex, false);
          return personFact(ctx, view, ancestorNoun(d, p.sex), p.sex, adj, via, p);
        }
        const sexes = top.map((p) => p.sex);
        const g = pluralGender(sexes);
        const { adj, via } = sideQualifiers(g, true);
        const allPassed = top.every((p) => !p.isLiving);
        return rich(
          '¿',
          capitalize(relPhrase(view, ancestorsNoun(d, sexes), g, true, adj, via)),
          ` ${ser(true, allPassed)} `,
          nameList(ctx, top, true),
          '?',
        );
      },
    });
  }

  return out;
}

function partnerCandidate(ctx: Ctx, view: Perspective, partner: Person): Candidate {
  return {
    id: 'partner',
    kind: 'partner',
    priority: 0,
    rank: RANK.partner,
    personIds: [partner.id],
    // "pareja" es femenino gramatical sin importar el sexo de la persona: "tu pareja", "la pareja de…".
    build: () => personFact(ctx, view, 'pareja', 'F', '', '', partner),
  };
}

function childrenCandidates(ctx: Ctx, view: Perspective, parent: Person): Candidate[] {
  const kids = pick(ctx, ctx.graph.childrenOfPerson(parent.id));
  if (!kids.length) return [];
  return [
    {
      id: 'children',
      kind: 'children',
      priority: 1,
      rank: RANK.children,
      personIds: kids.map((p) => p.id),
      build: () => {
        const sexes = kids.map((p) => p.sex);
        const phrase = relPhrase(view, childrenNoun(sexes), pluralGender(sexes), true);
        return rich('¿Entre ', phrase, kids.length === 1 ? ' está ' : ' están ', nameList(ctx, kids), '?');
      },
    },
  ];
}

// ------------------------------------------------------------------ piezas de texto

/** Confirmados, en orden de edad, hasta el máximo de nombres. */
function pick(ctx: Ctx, people: Person[]): Person[] {
  return people.filter(confirmed).sort(byAgeThenName).slice(0, ctx.maxNames);
}

/** "tu abuela materna" / "los tíos de Ana por parte de su mamá" */
function relPhrase(view: Perspective, noun: string, gender: Sex, plural: boolean, adj = '', via = ''): string {
  const n = adj ? `${noun} ${adj}` : noun;
  if (view.kind === 'you') return `${plural ? 'tus' : 'tu'} ${n}${via}`;
  return `${article(gender, plural)} ${n} de ${view.name}${via}`;
}

/** " por parte de tu mamá" / " por parte de su papá" / " por parte de Alex" */
function viaParent(view: Perspective, parent: Person): string {
  if (parent.sex === 'X') return ` por parte de ${shortName(parent)}`;
  return ` por parte de ${view.kind === 'you' ? 'tu' : 'su'} ${parentNoun(parent.sex)}`;
}

/**
 * Pregunta sobre una persona, en presente si vive y en pasado con recuerdo cálido si partió:
 * "¿Tu mamá es **María Martínez López**?" /
 * "¿Tu abuela materna fue **Rosa López** 🕯️, quien nos dejó en 1998?"
 */
function personFact(
  ctx: Ctx,
  view: Perspective,
  noun: string,
  gender: Sex,
  adj: string,
  via: string,
  person: Person,
  prefix = '',
): RichText {
  const phrase = relPhrase(view, noun, gender, false, adj, via);
  const lead = prefix ? `${prefix} ${phrase}` : capitalize(phrase);
  if (person.isLiving) return rich('¿', lead, ' es ', strong(fullName(person)), '?');
  return rich('¿', lead, ' fue ', strong(fullName(person)), memorialMark(person, ctx.symbol), ', ', memorialClause(person), '?');
}

/**
 * "**Juan**, **Pedro** 🕯️ e **Isabel**". Una sola persona va con nombre completo
 * (para distinguir homónimos); en listas basta el nombre de pila.
 */
function nameList(ctx: Ctx, people: Person[], forceFull = false): RichText {
  const useFull = forceFull || people.length === 1;
  const parts: RichText = [];
  people.forEach((p, i) => {
    const name = useFull ? fullName(p) : p.givenNames.trim();
    if (i > 0) parts.push({ text: i === people.length - 1 ? ` ${conjunctionBefore(name)} ` : ', ' });
    parts.push(strong(name));
    const mark = memorialMark(p, ctx.symbol);
    if (mark) parts.push({ text: mark });
  });
  return rich(parts);
}
