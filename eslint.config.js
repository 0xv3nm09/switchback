import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', '.tsc/**', 'node_modules/**', 'coverage/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },

  // ---- Zone rules — the must-not-import table, enforced from day one (§4) ----

  // shared: platform-agnostic types; nothing from the platform, server, client
  // or puzzle logic.
  {
    files: ['src/shared/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@devvit/*', '**/src/server/**', '**/src/client/**', '**/src/puzzle/**'],
              message: 'src/shared must stay usable on both sides — no platform, no UI, no logic',
            },
          ],
        },
      ],
    },
  },

  // puzzle: the core is pure functions over plain data — no platform, no UI.
  // This is what makes 1,000-board verification runnable in CI with no platform.
  {
    files: ['src/puzzle/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@devvit/*', '**/src/server/**', '**/src/client/**'],
              message: 'src/puzzle is pure — no platform imports, no UI imports',
            },
          ],
        },
      ],
    },
  },

  // client: never the solvers, never the server, never the server runtime.
  // The client must not be able to solve the board and does not receive it.
  {
    files: ['src/client/**/*.ts', 'src/client/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/src/puzzle/solver-*', '**/src/server/**', '@devvit/web/server'],
              message:
                'the client must never be able to solve the board or touch the server runtime',
            },
          ],
        },
      ],
    },
  },
);
