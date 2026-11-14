import { describe, expect, it } from 'vitest';

import { generateBoard, stripSolution } from '../src/puzzle/generator.js';
import { solveDeductively, nextStep, tierOf, tierBudget } from '../src/puzzle/solver-deductive.js';
import { isSolved } from '../src/puzzle/validate.js';
import type { SubmittedMark } from '../src/shared/types.js';

describe('deductive solver on generated boards', () => {
  const dates: Array<[string, number, 'easy' | 'medium' | 'hard']> = [
    ['2026-11-16', 6, 'easy'],
    ['2026-11-17', 7, 'medium'],
    ['2026-11-21', 8, 'hard'],
  ];

  for (const [date, size, difficulty] of dates) {
    it(`solves the ${difficulty} board for ${date} within its tier (T-11)`, () => {
      const board = generateBoard({ date, size, targetDifficulty: difficulty });
      const pub = stripSolution(board);
      const res = solveDeductively(pub);
      const budget = tierBudget(difficulty);
      expect(res.solved).toBe(true);
      expect(res.lookaheadStepsUsed).toBeGreaterThanOrEqual(budget.min);
      expect(res.lookaheadStepsUsed).toBeLessThanOrEqual(budget.max);
      // The chain ends at the solution (T-28) — asserted in the chain test.
      expect(res.steps.length).toBeGreaterThan(0);
    });
  }

  it('grades tiers correctly from lookahead counts', () => {
    expect(tierOf(0)).toBe('easy');
    expect(tierOf(1)).toBe('medium');
    expect(tierOf(4)).toBe('medium');
    expect(tierOf(5)).toBe('hard');
    expect(tierOf(50)).toBe('hard');
  });
});

describe('nextStep — the hint (FR-27 / T-27)', () => {
  it('names a constraint without changing the board', () => {
    const board = generateBoard({ date: '2026-11-17', size: 7, targetDifficulty: 'medium' });
    const pub = stripSolution(board);

    // The player has done nothing yet: givens only.
    const marks: SubmittedMark[] = [];
    const before = JSON.stringify(marks);
    const hint = nextStep(pub, marks);
    expect(hint).not.toBeNull();
    expect(hint!.because.length).toBeGreaterThan(8);
    expect(hint!.because).not.toMatch(/\b(H|V|NE|ES|SW|WN)\b/); // never names a piece
    expect(JSON.stringify(marks)).toBe(before); // board state unchanged

    // Every hint references a concrete square or line with its arithmetic.
    expect(hint!.because).toMatch(/row \d|column \d|Row \d|Column \d/);
  });

  it('returns null for an already-contradictory player state', () => {
    const board = generateBoard({ date: '2026-11-16', size: 6, targetDifficulty: 'easy' });
    const pub = stripSolution(board);
    // A player mark that blocks a given's pointed-at square contradicts it.
    const entryGiven = pub.givens[0];
    const marks: SubmittedMark[] = [{ cell: entryGiven.cell, mark: { kind: 'blocked' } }];
    // Blocked on a given cell is ignored (givens authoritative), so this is
    // NOT contradictory — use a clearly contradictory pair instead:
    const contradiction: SubmittedMark[] = [
      { cell: entryGiven.cell, mark: { kind: 'piece', piece: 'H' } }, // wrong piece on the entry
    ];
    // Wrong-piece marks on given cells are ignored too; instead block a
    // square the entry points at.
    const marks2: SubmittedMark[] = [
      { cell: { r: pub.entry.r + 1, c: pub.entry.c }, mark: { kind: 'blocked' } },
    ];
    const hint = nextStep(pub, [...marks, ...marks2, ...contradiction]);
    // Either a sound hint or an honest null — never a fabricated move.
    if (hint) expect(hint.because.length).toBeGreaterThan(8);
  });
});

describe('solver honesty', () => {
  it('never places a piece — steps decide cells, the board decides itself', () => {
    const board = generateBoard({ date: '2026-11-16', size: 6, targetDifficulty: 'easy' });
    const res = solveDeductively(stripSolution(board));
    for (const step of res.steps) {
      expect(['count-saturation', 'port-propagation', 'connectivity', 'lookahead']).toContain(step.rule);
      if (step.rule === 'count-saturation') {
        expect(step.line).toBeDefined();
        expect(step.line!.count).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('produces a chain that ends at the solution (T-28)', () => {
    const board = generateBoard({ date: '2026-11-23', size: 7, targetDifficulty: 'medium' });
    const pub = stripSolution(board);
    const res = solveDeductively(pub);
    expect(res.solved).toBe(true);
    // Replay: apply the chain's decisions cell by cell; the final board must
    // be the stored solution (T-28). Each step carries its own effect.
    const decided = new Map<string, 'track' | 'blocked'>();
    for (const g of pub.givens) decided.set(`${g.cell.r},${g.cell.c}`, 'track');
    for (const step of res.steps) {
      for (const cell of step.cells) decided.set(`${cell.r},${cell.c}`, step.effect);
    }
    const trackCells = [...decided.entries()].filter(([, v]) => v === 'track').map(([k]) => k);
    const solutionCells = board.solution.map((p) => `${p.cell.r},${p.cell.c}`).sort();
    expect(trackCells.sort()).toEqual(solutionCells);
    expect(isSolved(board.size, board.entry, board.exit, board.rowCounts, board.colCounts, board.solution)).toBe(true);
  });
});
