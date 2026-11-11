import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Pure-logic and smoke tests run in node; component tests opt into jsdom via
    // a `// @vitest-environment jsdom` pragma at the top of the file.
    environment: 'node',
    globals: true,
    include: [
      'tests/**/*.test.ts',
      'src/**/*.test.{ts,tsx}',
      'amplify/**/__tests__/**/*.test.ts',
    ],
  },
});
