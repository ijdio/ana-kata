// The contents. A plate is registered by its file alone: create `src/plates/pN-name.ts` (N = 0..7)
// with `export default` a Plate, and it is picked up here by its number. The table below gives every slot
// its numeral, title and one-line idea for the contents page; slots without a file show faint.
import type { AnyPlate } from '../engine/plate';

export interface Slot { n: number; numeral: string; title: string; idea: string; plate: AnyPlate | null }

const SLOTS: Omit<Slot, 'plate'>[] = [
  { n: 0, numeral: '0', title: 'Proof', idea: 'the engine, every part once' },
  { n: 1, numeral: 'I', title: 'The Flat Country', idea: 'a solid passing through a plane; a sphere arrives from nowhere' },
  { n: 2, numeral: 'II', title: 'The Shadow', idea: 'cube within cube, and the turn that brings the inner one out' },
  { n: 3, numeral: 'III', title: 'Hinton’s Cubes', idea: 'eight cells, each a colour, brought one by one into our space' },
  { n: 4, numeral: 'IV', title: 'The Unfolding', idea: 'a tesseract rolled across space prints its net: the cross' },
  { n: 5, numeral: 'V', title: 'The Sealed Box', idea: 'a bead moved kata, past the wall, and ana again' },
  { n: 6, numeral: 'VI', title: 'The Glove', idea: 'a half-turn through the fourth direction: left becomes right' },
  { n: 7, numeral: 'VII', title: 'The Six', idea: 'the night plate: six regular polychora, turning' },
];

const files = import.meta.glob<{ default: AnyPlate }>('./p[0-9]-*.ts', { eager: true });
const byNumber = new Map<number, AnyPlate>();
for (const [path, mod] of Object.entries(files)) {
  const m = /\/p(\d)-/.exec(path);
  if (m && mod.default) byNumber.set(Number(m[1]), mod.default);
}

/** All eight slots, 0 (the hidden proof plate) to VII. */
export const slots: Slot[] = SLOTS.map((s) => ({ ...s, plate: byNumber.get(s.n) ?? null }));
/** The seven plates shown on the contents page. */
export const contents: Slot[] = slots.filter((s) => s.n > 0);
export const plateFor = (n: number): AnyPlate | null => slots.find((s) => s.n === n)?.plate ?? null;
