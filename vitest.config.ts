import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts on purpose: the devvit() plugin is for the app
// build, not the test run. Tests are pure TypeScript with no platform.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
