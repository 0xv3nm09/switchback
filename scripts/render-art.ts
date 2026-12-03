/**
 * Renders the board art used in the README and the poster, straight from the
 * live generator and the shared geometry — so the pictures are the real board,
 * not a mock-up, and they stay true if the design tokens or geometry change.
 *
 *   npm run art
 *
 * The date below must NEVER be a date the game can serve. Boards are seeded
 * from their date, so rendering a live board's solution here would publish
 * that day's answer in the repository.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { generateBoard } from '../src/puzzle/generator.js';
import { CELL, PAD_LEFT, PAD_BOTTOM, COL_PILL_CY, rowPillCx, cellOrigin, svgViewBox, piecePath } from '../src/shared/geometry.js';
import type { Board } from '../src/shared/types.js';

const P = {
  paper: '#faf9f6', sunk: '#f1efe9', ink: '#16181d', inkSoft: '#4a4f58',
  rule: '#d9d6ce', line: '#c3341f', satisfied: '#2a6336',
};
const FONT = "ui-monospace, 'SF Mono', Menlo, monospace";

function pill(x: number, y: number, count: number, satisfied: boolean): string {
  const w = count >= 10 ? 40 : 32, h = 26;
  const tx = x - w / 2, ty = y - h / 2;
  const bg = satisfied ? `<rect width="${w}" height="${h}" rx="13" fill="${P.satisfied}"/>` : '';
  const fill = satisfied ? P.paper : P.inkSoft;
  // The strike is drawn, not text-decoration: FR-16's cue must survive any
  // renderer, and headless rasterisers routinely drop text-decoration.
  const strike = satisfied
    ? `<line x1="${w / 2 - 8}" y1="${h / 2}" x2="${w / 2 + 8}" y2="${h / 2}" stroke="${P.paper}" stroke-width="1.5" stroke-linecap="round"/>`
    : '';
  return `<g transform="translate(${tx}, ${ty})">${bg}<text x="${w / 2}" y="${h / 2}" dominant-baseline="central" text-anchor="middle" font-family="${FONT}" font-size="19" font-weight="${satisfied ? 700 : 400}" fill="${fill}">${count}</text>${strike}</g>`;
}

function render(board: Board, opts: { solved: boolean }): string {
  const size = board.size;
  const parts: string[] = [];

  for (let i = 1; i < size; i++) {
    parts.push(`<line x1="${i * CELL}" y1="0" x2="${i * CELL}" y2="${size * CELL}" stroke="${P.rule}" stroke-width="1.5"/>`);
    parts.push(`<line x1="0" y1="${i * CELL}" x2="${size * CELL}" y2="${i * CELL}" stroke="${P.rule}" stroke-width="1.5"/>`);
  }
  for (const g of board.givens) {
    const { x, y } = cellOrigin(g.cell);
    parts.push(`<rect x="${x + 3}" y="${y + 3}" width="${CELL - 6}" height="${CELL - 6}" rx="6" fill="url(#hatch)" opacity="0.55"/>`);
  }

  const shown = opts.solved ? board.solution : board.givens;
  const termKey = new Set([`${board.entry.r},${board.entry.c}`, `${board.exit.r},${board.exit.c}`]);
  for (const { cell, piece } of shown) {
    const { x, y } = cellOrigin(cell);
    const isTerm = termKey.has(`${cell.r},${cell.c}`);
    parts.push(`<path d="${piecePath(piece, x, y)}" stroke="${isTerm ? P.line : P.ink}" stroke-width="8" stroke-linecap="round" fill="none"/>`);
  }

  const e = cellOrigin(board.entry), x2 = cellOrigin(board.exit);
  parts.push(`<g stroke="${P.line}" stroke-width="8" stroke-linecap="round" fill="${P.line}">
    <line x1="${e.x}" y1="${e.y + CELL / 2}" x2="${e.x - PAD_LEFT + 4}" y2="${e.y + CELL / 2}"/>
    <circle cx="${e.x - PAD_LEFT + 6}" cy="${e.y + CELL / 2}" r="7" stroke="none"/>
    <line x1="${x2.x + CELL / 2}" y1="${x2.y + CELL}" x2="${x2.x + CELL / 2}" y2="${x2.y + PAD_BOTTOM - 4}"/>
    <circle cx="${x2.x + CELL / 2}" cy="${x2.y + PAD_BOTTOM - 6}" r="7" stroke="none"/>
  </g>`);

  for (let c = 0; c < size; c++) parts.push(pill(c * CELL + CELL / 2, COL_PILL_CY, board.colCounts[c]!, opts.solved));
  for (let r = 0; r < size; r++) parts.push(pill(rowPillCx(size), r * CELL + CELL / 2, board.rowCounts[r]!, opts.solved));

  const [vx, vy, vw, vh] = svgViewBox(size).split(' ').map(Number);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${svgViewBox(size)}" width="${vw}" height="${vh}">
<defs><pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
<rect width="8" height="8" fill="transparent"/><line x1="0" y1="0" x2="0" y2="8" stroke="${P.ink}" stroke-width="2" opacity="0.18"/>
</pattern></defs>
<rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="${P.sunk}"/>
${parts.join('\n')}
</svg>`;
}

function main(): void {
    mkdirSync('out', { recursive: true });
    // NEVER a live date. Boards are seeded from the date, so rendering a
    // real daily board's solution into the README would publish that day's
    // answer. 2019-07-04 predates the game by years and can never be served.
    const board = generateBoard({ date: '2019-07-04', size: 7, targetDifficulty: 'medium' });
    writeFileSync('out/board-unsolved.svg', render(board, { solved: false }));
    writeFileSync('out/board-solved.svg', render(board, { solved: true }));
    writeFileSync('out/board-meta.json', JSON.stringify({
      date: board.date, size: board.size, difficulty: board.difficulty,
      givens: board.givens.length, routeLength: board.solution.length,
      minDeductionSteps: board.minDeductionSteps,
    }, null, 2));
  console.log(`wrote out/board-{unsolved,solved}.svg — ${board.size}x${board.size} ${board.difficulty}, ${board.solution.length} cells`);
}

main();
