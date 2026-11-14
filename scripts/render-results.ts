/**
 * Render docs/RESULTS.md from evidence/generator-latest.json — the number on
 * the page is the number from the run (REPO-SPEC Gap 4).
 *
 *   npm run results
 */

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');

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

const raw = readFileSync(path.join(repo, 'evidence/generator-latest.json'), 'utf8');
const e = JSON.parse(raw) as Evidence;

const tierRow = (name: string): string => {
  const t = e.per_tier[name] ?? { count: 0, ok: 0 };
  return `| ${name} | ${t.ok} / ${t.count} |`;
};

const md = `# Results — measured, not claimed

**Receipt:** \`evidence/generator-latest.json\`, generated \`${e.generated_at}\`
by \`npm run gen:verify -- ${e.count}\` on ${e.workers} workers. Every number
below is rendered from that file — regenerate both with
\`npm run gen:verify -- ${e.count} && npm run results\`.

**Outcome: ${e.all_ok ? 'PASS' : 'FAIL'}** — ${e.count} consecutive daily
boards from ${e.start_date}, across all three published tiers.

| Check | Guarantee | Result |
|---|---|---|
| Uniqueness (FR-10 / T-10) | every board has exactly one solution | ${e.all_ok ? 'pass' : 'FAIL'} — exhaustive solver, stop-at-2 count |
| Deducibility (FR-11 / T-11) | solvable by deduction within its tier | ${e.all_ok ? 'pass' : 'FAIL'} — human-style solver incl. one-cell trials |
| Shape (FR-12 / T-12) | no degenerate line arithmetic | ${e.all_ok ? 'pass' : 'FAIL'} |
| Determinism (FR-13 / T-13) | regeneration is byte-identical | ${e.all_ok ? 'pass' : 'FAIL'} — sampled every 10th board |

| Tier | Unique + in-tier |
|---|---|
${['easy', 'medium', 'hard'].map(tierRow).join('\n')}

Generation time: p50 **${e.p50_gen_ms} ms**, p95 **${e.p95_gen_ms} ms** per
board; wall clock ${e.duration_s}s across ${e.workers} workers.

${e.failures.length === 0 ? '_No failures._' : `**Failures (${e.failures.length}):**\n\n${e.failures.map((f) => `- ${f}`).join('\n')}`}

## What each check runs

The gate (\`scripts/verify-generator.ts\`) generates each board with the
shipped engine, then — with the repo's own exhaustive solver — counts
solutions with a stop-at-2 limit, re-solves with the shipped deductive
solver and asserts the grade lands inside the tier's lookahead band, checks
line arithmetic is non-degenerate, and regenerates a sample to prove
byte-identity. CI runs a 200-board slice on every push
(\`.github/workflows/ci.yml\`); this file carries the full-run receipt.

## Third-party footprint

Runtime dependencies (what actually ships in the server bundle):
\`@devvit/*\` (BSD-3-Clause), \`hono\` + \`@hono/node-server\` (MIT),
\`react\` + \`react-dom\` (MIT). No third-party assets are bundled; the
puzzle genre is public domain and every line of the engine was written for
this project. See \`docs/FEEDBACK.md\` for the platform friction encountered
while building.
`;

writeFileSync(path.join(repo, 'docs/RESULTS.md'), md);
console.log(`docs/RESULTS.md rendered from evidence (${e.count} boards, all_ok=${e.all_ok})`);
