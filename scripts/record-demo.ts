/**
 * Records a demo of the real client playing the live board, end to end.
 *
 *   node --import tsx scripts/record-demo.ts
 *
 * Drives the actual built bundle against the local preview server in a
 * phone-sized viewport and records it with Playwright. Loaded WITHOUT
 * ?preview=1, so there is no PREVIEW chip and no sample "Preview Bot"
 * leaderboard rows — what is recorded is the real UI in its normal state.
 *
 * It is still the preview server, not Reddit: there is no feed around the
 * board. Say so wherever the recording is used.
 */
import { createRequire } from 'node:module';
import { mkdirSync, rmSync } from 'node:fs';
import { generateBoardForDate } from '../src/puzzle/generator.js';
import { tierForDate, todayUtc } from '../src/shared/dates.js';
import { cellOrigin, piecePath } from '../src/shared/geometry.js';
import type { Piece } from '../src/shared/types.js';

// Playwright is a global tool here, not a dependency of this repo — resolved
// at runtime so recording never adds a package to package.json.
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_PATH ?? '/opt/npm-tools/node_modules/playwright',
) as typeof import('playwright');

const OUT = 'recording';
const BASE = 'http://127.0.0.1:5175';
const TAP_MS = Number(process.env.TAP_MS ?? 90);

const date = todayUtc();
const board = generateBoardForDate(date, tierForDate(date));

const key = (r: number, c: number): string => `${r},${c}`;
const given = new Set(board.givens.map((g) => key(g.cell.r, g.cell.c)));
const sol = new Map<string, Piece>();
for (const p of board.solution) sol.set(key(p.cell.r, p.cell.c), p.piece);

/** The exact `d` the client will render for this cell's target piece. */
function expectedD(r: number, c: number): string {
  const piece = sol.get(key(r, c))!;
  const { x, y } = cellOrigin({ r, c });
  return piecePath(piece, x, y);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  recordVideo: { dir: OUT, size: { width: 390, height: 844 } },
});
const page = await ctx.newPage();

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.getByRole('group', { name: /puzzle board/ }).waitFor({ timeout: 15_000 });
await page.waitForTimeout(1200); // let the viewer register the board

const cellAt = (r: number, c: number) =>
  page.getByRole('button', { name: new RegExp(`^row ${r + 1} column ${c + 1},`) });

/** True once a .sb-track path with exactly this `d` is in the DOM. */
const hasPath = (d: string): Promise<boolean> =>
  page.evaluate(
    (want) => [...document.querySelectorAll('path.sb-track')].some((p) => p.getAttribute('d') === want),
    d,
  );

let laid = 0;
let crossed = 0;

for (let r = 0; r < board.size; r++) {
  for (let c = 0; c < board.size; c++) {
    const k = key(r, c);
    if (given.has(k)) continue;
    const cell = cellAt(r, c);

    if (!sol.has(k)) {
      // Not on the route: one tap marks it blocked (an X). Commit needs every
      // square decided, and an empty square does not count as a decision.
      await cell.click();
      crossed++;
      await page.waitForTimeout(TAP_MS);
      continue;
    }

    // On the route: tap through the cycle until the target piece is rendered.
    const want = expectedD(r, c);
    for (let i = 0; i < 10 && !(await hasPath(want)); i++) {
      await cell.click();
      await page.waitForTimeout(TAP_MS);
    }
    if (!(await hasPath(want))) throw new Error(`could not place ${k} (${sol.get(k)!})`);
    laid++;
  }
}

console.log(`placed ${laid} pieces, crossed ${crossed} squares`);

const commit = page.getByRole('button', { name: 'Commit' });
await commit.waitFor();
if (await commit.isDisabled()) throw new Error('Commit still disabled — board not fully decided');
await page.waitForTimeout(900);
await commit.click();

// The train runs, then the result card lands. Wait for the card, not a timer.
await page.getByText(/Solved|Flawless/i).first().waitFor({ timeout: 30_000 });
await page.waitForTimeout(2500);
await page.mouse.wheel(0, 500);
await page.waitForTimeout(2500);

await ctx.close(); // flushes the video file
await browser.close();
console.log(`video written under ${OUT}/`);
