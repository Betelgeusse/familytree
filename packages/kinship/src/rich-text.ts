/** Texto con énfasis, para que cada interfaz lo pinte a su manera (negritas en web, etc.). */
export interface RichSegment {
  text: string;
  strong?: boolean;
}

export type RichText = RichSegment[];

export type RichInput = string | RichSegment | RichText | null | undefined | false;

export function strong(text: string): RichSegment {
  return { text, strong: true };
}

/** Une piezas en un RichText y fusiona los segmentos contiguos con el mismo estilo. */
export function rich(...parts: RichInput[]): RichText {
  const out: RichText = [];
  const add = (seg: RichSegment) => {
    if (!seg.text) return;
    const last = out[out.length - 1];
    if (last && !!last.strong === !!seg.strong) last.text += seg.text;
    else out.push(seg.strong ? { text: seg.text, strong: true } : { text: seg.text });
  };
  for (const part of parts) {
    if (!part) continue;
    if (typeof part === 'string') add({ text: part });
    else if (Array.isArray(part)) part.forEach(add);
    else add(part);
  }
  return out;
}

export function toPlainText(text: RichText): string {
  return text.map((s) => s.text).join('');
}

export function toMarkdown(text: RichText): string {
  return text.map((s) => (s.strong ? `**${s.text}**` : s.text)).join('');
}
