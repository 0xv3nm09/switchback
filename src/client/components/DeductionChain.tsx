import type { JSX } from 'react';

import type { DeductionStep } from '../../shared/types.js';

/**
 * The deduction-chain replay (S-04, FR-28): the solver's ordered reasoning.
 * Readable on its own; rule labels are letter-spaced caps in the transit
 * grammar.
 */
export function DeductionChain({ steps }: { steps: DeductionStep[] }): JSX.Element {
  return (
    <ol className="sb-chain" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {steps.map((step, i) => (
        <li key={i} className="sb-chainstep">
          <span className="sb-chainnum">{String(i + 1).padStart(2, '0')}</span>
          <span>
            <span className="sb-chainrule">{ruleLabel(step.rule)}</span>
            {' '}
            {step.because}
          </span>
        </li>
      ))}
    </ol>
  );
}

function ruleLabel(rule: DeductionStep['rule']): string {
  switch (rule) {
    case 'count-saturation':
      return 'line arithmetic';
    case 'port-propagation':
      return 'ends';
    case 'connectivity':
      return 'the run';
    case 'lookahead':
      return 'trial';
  }
}
