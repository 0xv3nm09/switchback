/** Live check of the two-step Reset against the preview server. */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(
  '/opt/npm-tools/node_modules/playwright',
) as typeof import('playwright');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
const fails: string[] = [];
const check = (name: string, ok: boolean): void => {
  console.log(`${ok ? '  ok  ' : '  ** '}${name}`);
  if (!ok) fails.push(name);
};

await page.goto('http://127.0.0.1:5175', { waitUntil: 'networkidle' });
await page.getByRole('group', { name: /puzzle board/ }).waitFor();

const reset = () => page.getByRole('button', { name: /Clear the board|Tap again to clear/ });
const marks = () => page.locator('path.sb-track, g.sb-blocked').count();

// Givens render as .sb-track too and are permanent, so "cleared" means back
// to this baseline, not zero.
const baseline = await marks();
check('Reset hidden on an untouched board', !(await reset().isVisible().catch(() => false)));

// Lay a few marks.
for (const [r, c] of [[0, 0], [0, 1], [0, 2]] as const) {
  await page.getByRole('button', { name: new RegExp(`^row ${r + 1} column ${c + 1},`) }).click();
}
const before = await marks();
check(`marks laid (${before} drawn)`, before > 0);
check('Reset appears once there is something to clear', await reset().isVisible());

// First tap arms, does not clear.
await reset().click();
check('first tap does NOT clear', (await marks()) === before);
check('label changes to "Tap again to clear"', (await reset().innerText()).includes('Tap again'));

// Playing on disarms it.
await page.getByRole('button', { name: /^row 2 column 1,/ }).click();
check('laying another piece disarms it', (await reset().innerText()).trim() === 'Reset');

// Two taps in a row clear.
await reset().click();
await reset().click();
await page.waitForTimeout(300);
check(`two taps clear the board (back to ${baseline} givens)`, (await marks()) === baseline);
check('Reset hides again after clearing', !(await reset().isVisible().catch(() => false)));

// Auto-disarm after the arm window.
await page.getByRole('button', { name: /^row 1 column 1,/ }).click();
await reset().click();
check('armed', (await reset().innerText()).includes('Tap again'));
await page.waitForTimeout(4600);
check('auto-disarms after ~4s', (await reset().innerText()).trim() === 'Reset');

await browser.close();
console.log(fails.length === 0 ? '\nALL PASS' : `\nFAILED: ${fails.join(', ')}`);
process.exit(fails.length === 0 ? 0 : 1);
