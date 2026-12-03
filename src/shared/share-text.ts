import { PIECE_PORTS, N, E, S, W } from './pieces.js';
import type { Cell, Piece } from './types.js';

/**
 * The shareable text result (A1) — Wordle's growth mechanism, adapted: the
 * route itself is a picture made of box-drawing characters.
 *
 * It is NOT Wordle's trade. Wordle's grid is spoiler-free by construction —
 * coloured squares, no letters. This grid is the answer. So every route row
 * ships wrapped in Reddit's spoiler markup (`>!…!<`), which renders hidden
 * until tapped: the result can be pasted into the day's own thread without
 * spoiling it for anyone who has not played.
 *
 * Wrapped PER ROW on purpose. Reddit's spoiler syntax is reliable inline but
 * not across newlines, so one span per row is what actually stays hidden.
 * The header and stats lines sit outside the spoiler — they give away nothing
 * and are what makes the paste readable as a result. Stats are always factual
 * (FR-43).
 */

const GLYPH: Record<string, string> = {
  'N|E': '╰', // connects up and right
  'E|S': '╭', // down and right
  'S|W': '╮', // down and left
  'W|N': '╯', // up and left
  'N|S': '│',
  'E|W': '─',
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Deterministic UTC date label: "Sat 14 Nov". */
export function dateLabel(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export function routeToShareText(input: {
  date: string;
  size: number;
  difficulty: string;
  timeLabel: string;
  streak?: number;
  hints: number;
  placements: Array<{ cell: Cell; piece: Piece }>;
  entry: Cell;
  exit: Cell;
}): string {
  const { size, placements, entry, exit } = input;
  const pieces = new Map<string, Piece>(
    placements.map((p) => [`${p.cell.r},${p.cell.c}`, p.piece]),
  );
  const isTerminal = (r: number, c: number): boolean =>
    (r === entry.r && c === entry.c) || (r === exit.r && c === exit.c);

  const glyphAt = (r: number, c: number): string => {
    if (isTerminal(r, c)) return '●'; // station dot, transit-diagram style
    const piece = pieces.get(`${r},${c}`);
    if (!piece) return '·';
    const ports = PIECE_PORTS[piece];
    const dirs = [ports & N && 'N', ports & E && 'E', ports & S && 'S', ports & W && 'W'].filter(Boolean) as string[];
    return GLYPH[dirs.join('|')] ?? '·';
  };

  const grid: string[] = [];
  for (let r = 0; r < size; r++) {
    let line = '';
    for (let c = 0; c < size; c++) line += glyphAt(r, c);
    grid.push(line);
  }

  const lines = [
    `Switchback · ${dateLabel(input.date)} · ${input.difficulty} ${size}×${size} · ${input.timeLabel}`,
    ...grid.map((row) => `>!${row}!<`),
    `${input.hints === 0 ? 'no hints' : `${input.hints} hint${input.hints === 1 ? '' : 's'}`}${input.streak !== undefined ? ` · streak ${input.streak}` : ''}`,
  ];
  return lines.join('\n');
}
