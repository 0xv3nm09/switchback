/**
 * The T-10 gate: generate N consecutive daily boards and prove, for every
 * one of them, that:
 *   - it has exactly one solution            (FR-10 / T-10)
 *   - it is solvable by deduction alone within its declared tier (FR-11 / T-11)
 *   - no line arithmetic is degenerate       (FR-12 / T-12)
 *   - regenerating the same date is byte-identical (FR-13 / T-13, sampled)
 *   - the stored solution validates          (belt and braces)
 *
 * Runs the dates across worker processes so a full 1,000-board pass takes
 * minutes, not an hour. Exits non-zero on any failure.
 *
 *   node --import tsx scripts/verify-generator.ts [count] [--workers K]
 */

import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

interface WorkerArgs {
  count: number;
  workers: number;
}

function parseArgs(): WorkerArgs {
  const argv = process.argv.slice(2);
  let count = 1000;
  let workers = Math.max(2, Math.min(8, os.cpus().length - 1));
  for (let i = 0; i < argv.length; i++) {
    if (/^\d+$/.test(argv[i])) count = Number(argv[i]);
    if (argv[i] === '--workers' && argv[i + 1]) workers = Number(argv[i + 1]);
  }
  return { count, workers: Math.max(1, Math.min(workers, count)) };
}

/** Dates are consecutive so the §6.4 cadence cycles naturally. */
function startDate(): string {
  // A Monday, so week one reads like launch week.
  return '2026-11-16';
}

function addDays(date: string, days: number): string {
  const t = new Date(`${date}T00:00:00Z`).getTime() + days * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Worker mode: verify a slice of the dates, report NDJSON lines on stdout.
// ---------------------------------------------------------------------------

async function runWorker(workerIndex: number, workerCount: number, count: number): Promise<number> {
  const { generateBoard, stripSolution } = await import('../src/puzzle/generator.js');
  const { countSolutions } = await import('../src/puzzle/solver-exhaustive.js');
  const { solveDeductively, tierBudget } = await import('../src/puzzle/solver-deductive.js');
  const { isSolved } = await import('../src/puzzle/validate.js');
  const { tierForDate } = await import('../src/shared/dates.js');

  const start = startDate();
  const failures: string[] = [];
  const boards: Array<{ date: string; tier: string; ok: boolean; genMs: number }> = [];
  let checked = 0;

  for (let n = workerIndex; n < count; n += workerCount) {
    const date = addDays(start, n);
    const tier = tierForDate(date);
    const failuresAtStart = failures.length;
    const genStart = performance.now();
    const board = generateBoard({ date, size: tier.size, targetDifficulty: tier.difficulty });
    const genMs = performance.now() - genStart;
    const pub = stripSolution(board);

    const unique = countSolutions(pub, 2);
    if (unique !== 1) failures.push(`${date}: uniqueness count ${unique} (FR-10)`);

    const grade = solveDeductively(pub);
    const budget = tierBudget(tier.difficulty);
    if (!grade.solved) failures.push(`${date}: deductive solver did not reach the solution (FR-11)`);
    else if (grade.lookaheadStepsUsed < budget.min || grade.lookaheadStepsUsed > budget.max)
      failures.push(
        `${date}: graded ${grade.lookaheadStepsUsed} lookahead, tier ${tier.difficulty} allows [${budget.min}, ${budget.max}] (FR-11)`,
      );

    const nonZeroRows = board.rowCounts.some((n) => n > 0);
    const nonZeroCols = board.colCounts.some((n) => n > 0);
    if (!nonZeroRows || !nonZeroCols) failures.push(`${date}: degenerate counts (FR-12)`);

    if (!isSolved(board.size, board.entry, board.exit, board.rowCounts, board.colCounts, board.solution))
      failures.push(`${date}: stored solution does not validate`);

    // FR-13: byte-identical regeneration, sampled every 10th board.
    if (n % 10 === workerIndex % 10) {
      const again = generateBoard({ date, size: tier.size, targetDifficulty: tier.difficulty });
      if (JSON.stringify(again) !== JSON.stringify(board)) failures.push(`${date}: regeneration is not byte-identical (FR-13)`);
    }

    checked += 1;
    boards.push({ date, tier: tier.difficulty, ok: failuresAtStart === failures.length, genMs: Math.round(genMs) });
    if (checked % 25 === 0) process.stdout.write(`${JSON.stringify({ progress: checked })}\n`);
  }

  process.stdout.write(`${JSON.stringify({ worker: workerIndex, checked, failures, boards })}\n`);
  return failures.length === 0 ? 0 : 1;
}

// ---------------------------------------------------------------------------
// Parent mode: spawn workers, aggregate, write the evidence receipt.
// ---------------------------------------------------------------------------

interface BoardRecord { date: string; tier: string; ok: boolean; genMs: number }
interface Evidence {
  generated_at: string;
  start_date: string;
  count: number;
  workers: number;
  all_ok: boolean;
  per_tier: Record<string, { count: number; ok: number }>;
  duration_s: number;
  p50_gen_ms: number;
  p95_gen_ms: number;
  failures: string[];
}

function writeEvidence(evidence: Evidence, outPath: string): void {
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(evidence, null, 2) + '\n');
}

async function runParent(count: number, workers: number, evidencePath: string): Promise<number> {
  const started = Date.now();
  console.log(`verify-generator: ${count} boards from ${startDate()}, ${workers} workers`);

  const children = Array.from({ length: workers }, (_, k) => {
    const child = spawn(
      process.execPath,
      ['--import', 'tsx', path.join(here, 'verify-generator.ts'), '--worker', String(k), '--workers', String(workers), '--count', String(count)],
      { stdio: ['ignore', 'pipe', 'inherit'] },
    );
    return { child, index: k, buffer: '' };
  });

  const results = await Promise.all(
    children.map(
      ({ child, index, buffer }) =>
        new Promise<{ index: number; checked: number; failures: string[]; boards: BoardRecord[] }>((resolve, reject) => {
          child.stdout.on('data', (chunk: Buffer) => {
            const text = buffer + chunk.toString();
            const lines = text.split('\n');
            lines.pop(); // partial trailing line
            for (const line of lines) {
              if (!line.trim()) continue;
              try {
                const msg = JSON.parse(line) as { progress?: number; checked?: number; failures?: string[] };
                if (msg.progress) process.stdout.write('.');
                if (msg.failures)
                  resolve({
                    index,
                    checked: msg.checked ?? 0,
                    failures: msg.failures,
                    boards: (msg.boards ?? []) as BoardRecord[],
                  });
              } catch {
                // partial line — ignore
              }
            }
            void buffer;
          });
          child.on('exit', (code) => {
            if (code !== 0) reject(new Error(`worker ${index} exited with ${code}`));
          });
          child.on('error', reject);
        }),
    ),
  );

  console.log('');
  const totalChecked = results.reduce((a, r) => a + r.checked, 0);
  const allBoards = results.flatMap((r) => r.boards);
  const allFailures = results.flatMap((r) => r.failures);
  const seconds = Math.round((Date.now() - started) / 1000);

  // The receipt: everything docs/RESULTS.md claims renders from this file.
  const genSorted = [...allBoards.map((b) => b.genMs)].sort((a, b) => a - b);
  const pct = (arr: number[], p: number): number => arr[Math.min(arr.length - 1, Math.floor(p * arr.length))] ?? 0;
  const perTier: Record<string, { count: number; ok: number }> = {};
  for (const b of allBoards) {
    const t = (perTier[b.tier] ??= { count: 0, ok: 0 });
    t.count += 1;
    if (b.ok) t.ok += 1;
  }
  const evidence: Evidence = {
    generated_at: new Date().toISOString(),
    start_date: startDate(),
    count: totalChecked,
    workers,
    all_ok: allFailures.length === 0 && totalChecked === count,
    per_tier: perTier,
    duration_s: seconds,
    p50_gen_ms: Math.round(pct(genSorted, 0.5)),
    p95_gen_ms: Math.round(pct(genSorted, 0.95)),
    failures: allFailures,
  };
  writeEvidence(evidence, evidencePath);
  console.log(`evidence written: ${evidencePath} (all_ok=${evidence.all_ok})`);

  if (allFailures.length > 0) {
    console.error(`FAILED — ${allFailures.length} problem(s) across ${totalChecked} boards in ${seconds}s:`);
    for (const f of allFailures.slice(0, 50)) console.error(`  - ${f}`);
    return 1;
  }
  console.log(`OK — ${totalChecked} boards verified: unique, deduction-solvable in tier, non-degenerate, deterministic. ${seconds}s`);
  return 0;
}

const argv = process.argv.slice(2);
const workerFlag = argv.indexOf('--worker');
if (workerFlag !== -1) {
  const index = Number(argv[workerFlag + 1]);
  const workersFlag = argv.indexOf('--workers');
  const workerCount = workersFlag !== -1 ? Number(argv[workersFlag + 1]) : 1;
  const countFlag = argv.indexOf('--count');
  const count = countFlag !== -1 ? Number(argv[countFlag + 1]) : 1000;
  runWorker(index, workerCount, count).then((code) => process.exit(code));
} else {
  const { count, workers } = parseArgs();
  const evidenceFlag = argv.indexOf('--evidence');
  const evidencePath =
    evidenceFlag !== -1 ? argv[evidenceFlag + 1] : 'evidence/generator-latest.json';
  runParent(count, workers, evidencePath).then((code) => process.exit(code));
}
