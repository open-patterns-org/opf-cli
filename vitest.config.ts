import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.ts'],
    testTimeout: 30_000, // the tests start many processes
    exclude: ['test/helpers.ts', 'test/fixtures/**'],
  },
});
