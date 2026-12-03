/**
 * Renders every image the README and the Devpost entry use, straight from the
 * live generator and the shared geometry — so the pictures are the real board,
 * not a mock-up, and they stay true if the design tokens or geometry change.
 *
 *   npm run art
 *
 * Outputs into docs/screenshots/:
 *   board-unsolved.svg   the puzzle as presented
 *   board-solved.svg     the same board finished
 *   poster.svg           light theme
 *   poster-dark.svg      dark theme — the same tokens, the other palette
 *
 * The render date must NEVER be a date the game can serve. Boards are seeded
 * from their date, so rendering a live board's solution here would publish
 * that day's answer in the repository. 2019-07-04 predates the game by years.
 */
import { writeFileSync, mkdirSync } from 'node:fs';

import { generateBoard } from '../src/puzzle/generator.js';
import {
  CELL,
  COL_PILL_CY,
  PAD_BOTTOM,
  PAD_LEFT,
  cellOrigin,
  piecePath,
  rowPillCx,
  svgViewBox,
} from '../src/shared/geometry.js';
import type { Board } from '../src/shared/types.js';

const RENDER_DATE = '2019-07-04';

/** Mirrors the two palettes in src/client/tokens.css. */
type Theme = {
  name: string;
  paper: string;
  sunk: string;
  ink: string;
  inkSoft: string;
  rule: string;
  line: string;
  satisfied: string;
  /** Text colour on the filled satisfied pill. */
  satisfiedFg: string;
};

const LIGHT: Theme = {
  name: 'light', paper: '#faf9f6', sunk: '#f1efe9', ink: '#16181d',
  inkSoft: '#4a4f58', rule: '#d9d6ce', line: '#c3341f',
  satisfied: '#2a6336', satisfiedFg: '#faf9f6',
};

const DARK: Theme = {
  name: 'dark', paper: '#14161a', sunk: '#1b1e24', ink: '#f2f0ea',
  inkSoft: '#a8aeb8', rule: '#2f343d', line: '#ff7a66',
  satisfied: '#7fd196', satisfiedFg: '#10161a',
};

const MONO = "ui-monospace, 'SF Mono', Menlo, monospace";
const SANS = "'Helvetica Neue', Helvetica, Arial, sans-serif";

function pill(T: Theme, x: number, y: number, count: number, satisfied: boolean): string {
  const w = count >= 10 ? 40 : 32;
  const h = 26;
  const bg = satisfied ? `<rect width="${w}" height="${h}" rx="13" fill="${T.satisfied}"/>` : '';
  const fill = satisfied ? T.satisfiedFg : T.inkSoft;
  // The strike is drawn, not text-decoration: FR-16's cue must survive any
  // renderer, and headless rasterisers routinely drop text-decoration.
  const strike = satisfied
    ? `<line x1="${w / 2 - 8}" y1="${h / 2}" x2="${w / 2 + 8}" y2="${h / 2}" stroke="${T.satisfiedFg}" stroke-width="1.5" stroke-linecap="round"/>`
    : '';
  return `<g transform="translate(${x - w / 2}, ${y - h / 2})">${bg}<text x="${w / 2}" y="${h / 2}" dominant-baseline="central" text-anchor="middle" font-family="${MONO}" font-size="19" font-weight="${satisfied ? 700 : 400}" fill="${fill}">${count}</text>${strike}</g>`;
}

/** The board itself, as the game draws it. `solved` shows the finished route. */
function boardBody(T: Theme, board: Board, solved: boolean): string {
  const size = board.size;
  const parts: string[] = [];

  for (let i = 1; i < size; i++) {
    parts.push(`<line x1="${i * CELL}" y1="0" x2="${i * CELL}" y2="${size * CELL}" stroke="${T.rule}" stroke-width="1.5"/>`);
    parts.push(`<line x1="0" y1="${i * CELL}" x2="${size * CELL}" y2="${i * CELL}" stroke="${T.rule}" stroke-width="1.5"/>`);
  }
  for (const g of board.givens) {
    const { x, y } = cellOrigin(g.cell);
    parts.push(`<rect x="${x + 3}" y="${y + 3}" width="${CELL - 6}" height="${CELL - 6}" rx="6" fill="url(#hatch-${T.name})" opacity="0.55"/>`);
  }

  const termKey = new Set([`${board.entry.r},${board.entry.c}`, `${board.exit.r},${board.exit.c}`]);
  for (const { cell, piece } of solved ? board.solution : board.givens) {
    const { x, y } = cellOrigin(cell);
    const isTerm = termKey.has(`${cell.r},${cell.c}`);
    parts.push(`<path d="${piecePath(piece, x, y)}" stroke="${isTerm ? T.line : T.ink}" stroke-width="8" stroke-linecap="round" fill="none"/>`);
  }

  const e = cellOrigin(board.entry);
  const x2 = cellOrigin(board.exit);
  parts.push(`<g stroke="${T.line}" stroke-width="8" stroke-linecap="round" fill="${T.line}">
<line x1="${e.x}" y1="${e.y + CELL / 2}" x2="${e.x - PAD_LEFT + 4}" y2="${e.y + CELL / 2}"/>
<circle cx="${e.x - PAD_LEFT + 6}" cy="${e.y + CELL / 2}" r="7" stroke="none"/>
<line x1="${x2.x + CELL / 2}" y1="${x2.y + CELL}" x2="${x2.x + CELL / 2}" y2="${x2.y + PAD_BOTTOM - 4}"/>
<circle cx="${x2.x + CELL / 2}" cy="${x2.y + PAD_BOTTOM - 6}" r="7" stroke="none"/>
</g>`);

  for (let c = 0; c < size; c++) parts.push(pill(T, c * CELL + CELL / 2, COL_PILL_CY, board.colCounts[c]!, solved));
  for (let r = 0; r < size; r++) parts.push(pill(T, rowPillCx(size), r * CELL + CELL / 2, board.rowCounts[r]!, solved));

  return parts.join('\n');
}

function hatch(T: Theme): string {
  return `<pattern id="hatch-${T.name}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
<rect width="8" height="8" fill="transparent"/><line x1="0" y1="0" x2="0" y2="8" stroke="${T.ink}" stroke-width="2" opacity="0.18"/>
</pattern>`;
}

function boardSvg(T: Theme, board: Board, solved: boolean): string {
  const vb = svgViewBox(board.size).split(' ').map(Number) as [number, number, number, number];
  const [vx, vy, vw, vh] = vb;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${svgViewBox(board.size)}" width="${vw}" height="${vh}">
<defs>${hatch(T)}</defs>
<rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="${T.sunk}"/>
${boardBody(T, board, solved)}
</svg>`;
}

function poster(T: Theme, board: Board): string {
  const W = 1200;
  const H = 630;
  const vb = svgViewBox(board.size).split(' ').map(Number) as [number, number, number, number];
  const [vx, vy, vw, vh] = vb;
  const boxSize = 470;
  const s = boxSize / Math.max(vw, vh);
  const bx = W - boxSize - 72;
  const by = (H - boxSize) / 2;

  const facts: Array<[string, string]> = [
    ['1,000', 'boards verified unique'],
    ['0', 'solutions ever sent to the client'],
    ['AA', 'contrast, both themes'],
    ['tap only', 'no drag, works inline'],
  ];
  const factSvg = facts
    .map(([n, l], i) => {
      const y = 476 + i * 30;
      return `<text x="72" y="${y}" font-family="${MONO}" font-size="17" font-weight="700" fill="${T.line}">${n}</text>
<text x="168" y="${y}" font-family="${SANS}" font-size="17" fill="${T.inkSoft}">${l}</text>`;
    })
    .join('\n');

  const lines = [
    'Lay one continuous track from entrance to exit.',
    'Numbers say how many pieces each row and column holds.',
    'Exactly one solution, proven before it ships.',
  ];

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>${hatch(T)}</defs>
<rect width="${W}" height="${H}" fill="${T.paper}"/>
<rect x="0" y="0" width="${W}" height="8" fill="${T.line}"/>
<text x="72" y="150" font-family="${SANS}" font-size="78" font-weight="800" letter-spacing="-2" fill="${T.ink}">Switchback</text>
<line x1="72" y1="182" x2="300" y2="182" stroke="${T.line}" stroke-width="6" stroke-linecap="round"/>
<text x="72" y="236" font-family="${SANS}" font-size="27" fill="${T.ink}">The daily transit puzzle for Reddit.</text>
${lines.map((l, i) => `<text x="72" y="${296 + i * 30}" font-family="${SANS}" font-size="19" fill="${T.inkSoft}">${l}</text>`).join('\n')}
<text x="72" y="418" font-family="${MONO}" font-size="15" letter-spacing="1.5" fill="${T.line}" font-weight="700">ONE BOARD A DAY · EVERYONE PLAYS THE SAME ONE</text>
${factSvg}
<g transform="translate(${bx}, ${by}) scale(${s}) translate(${-vx}, ${-vy})">
<rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="${T.sunk}"/>
${boardBody(T, board, true)}
</g>
<rect x="${bx}" y="${by}" width="${boxSize}" height="${boxSize * (vh / vw)}" fill="none" stroke="${T.rule}" stroke-width="2" rx="4"/>
</svg>`;
}

function main(): void {
  const board = generateBoard({ date: RENDER_DATE, size: 7, targetDifficulty: 'medium' });
  const dir = 'docs/screenshots';
  mkdirSync(dir, { recursive: true });

  writeFileSync(`${dir}/board-unsolved.svg`, boardSvg(LIGHT, board, false));
  writeFileSync(`${dir}/board-solved.svg`, boardSvg(LIGHT, board, true));
  writeFileSync(`${dir}/poster.svg`, poster(LIGHT, board));
  writeFileSync(`${dir}/poster-dark.svg`, poster(DARK, board));
  writeFileSync(
    `${dir}/board-meta.json`,
    JSON.stringify(
      {
        renderedFrom: RENDER_DATE,
        note: 'Never a live puzzle date — see the header of scripts/render-art.ts.',
        size: board.size,
        difficulty: board.difficulty,
        givens: board.givens.length,
        routeLength: board.solution.length,
        minDeductionSteps: board.minDeductionSteps,
      },
      null,
      2,
    ) + '\n',
  );

  console.log(
    `wrote ${dir}/{board-unsolved,board-solved,poster,poster-dark}.svg — ` +
      `${board.size}x${board.size} ${board.difficulty}, ${board.solution.length} cells, ${board.givens.length} givens`,
  );
}

main();
