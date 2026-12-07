/**
 * Prints a human-readable walkthrough of one date's board: the puzzle as the
 * player sees it, then the solution drawn with box characters.
 *
 * LOCAL ONLY — never commit its output. Boards are date-seeded, so a
 * rendered solution for a live date is that day's answer.
 *
 *   npx tsx scripts/walkthrough.ts 2026-12-07
 */
import { generateBoardForDate } from '../src/puzzle/generator.js';
import { tierForDate } from '../src/shared/dates.js';
import type { Board, Piece } from '../src/shared/types.js';

const GLYPH: Record<Piece, string> = {
  H: '━', V: '┃', NE: '┗', ES: '┏', SW: '┓', WN: '┛',
};

// Defaults to the same pinned non-live date as scripts/render-art.ts. Pass a
// real date explicitly when you mean to; never commit that output.
const date = process.argv[2] ?? '2019-07-04';
const tier = tierForDate(date as never);
const board: Board = generateBoardForDate(date, tier);

const sol = new Map<string, Piece>();
for (const p of board.solution) sol.set(`${p.cell.r},${p.cell.c}`, p.piece);
const given = new Set(board.givens.map((g) => `${g.cell.r},${g.cell.c}`));

const label = (r: number, c: number): string =>
  `${String.fromCharCode(65 + c)}${r + 1}`;

function draw(showSolution: boolean): string {
  const n = board.size;
  const head = '    ' + Array.from({ length: n }, (_, c) => String.fromCharCode(65 + c)).join(' ');
  const lines = [head];
  for (let r = 0; r < n; r++) {
    const cells: string[] = [];
    for (let c = 0; c < n; c++) {
      const k = `${r},${c}`;
      const piece = sol.get(k);
      if (given.has(k)) cells.push(piece ? GLYPH[piece] : '?');
      else if (showSolution && piece) cells.push(GLYPH[piece]);
      else cells.push(showSolution ? '·' : '·');
    }
    lines.push(`${String(r + 1).padStart(2)} │${cells.join(' ')}│ ${board.rowCounts[r]}`);
  }
  lines.push('    ' + board.colCounts.join(' '));
  return lines.join('\n');
}

console.log(`Date      ${date}`);
console.log(`Tier      ${tier.difficulty} ${tier.size}×${tier.size}`);
console.log(`Entry     ${label(board.entry.r, board.entry.c)}  (track enters from the LEFT edge)`);
console.log(`Exit      ${label(board.exit.r, board.exit.c)}  (track leaves through the BOTTOM edge)`);
console.log(`Givens    ${board.givens.length} pre-placed, cannot be changed`);
console.log(`Deduction ${board.minDeductionSteps} steps\n`);

console.log('WHAT YOU SEE (givens only; row counts right, column counts below)\n');
console.log(draw(false));

console.log('\n\nTHE SOLUTION — bold cells are givens, lay the rest\n');
console.log(draw(true));

console.log('\n\nCELL BY CELL (skip the givens — they are already placed)\n');
const rows: string[] = [];
for (let r = 0; r < board.size; r++) {
  const items: string[] = [];
  for (let c = 0; c < board.size; c++) {
    const k = `${r},${c}`;
    const piece = sol.get(k);
    if (!piece || given.has(k)) continue;
    items.push(`${label(r, c)}=${GLYPH[piece]}`);
  }
  if (items.length) rows.push(`  row ${r + 1}:  ${items.join('   ')}`);
}
console.log(rows.join('\n'));
const toPlace = board.size * board.size - board.givens.length;
const blanks = toPlace - (board.solution.length - board.givens.length);
console.log(`\n  ${board.solution.length - board.givens.length} pieces to lay · ${blanks} squares stay empty (mark them X or leave them)`);
