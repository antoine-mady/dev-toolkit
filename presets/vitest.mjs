// Generic Vitest base (no import of vitest, so it works with any plugin setup).
//   import { mergeConfig, defineConfig } from 'vitest/config';
//   import { sharedTestConfig } from './.dev-toolkit/presets/vitest.mjs';
//   export default mergeConfig(sharedTestConfig(), defineConfig({ test: { environment: 'jsdom' } }));
export function sharedTestConfig({ include, exclude = [], coverageExclude = [] } = {}) {
  return {
    test: {
      environment: 'node',
      include: include ?? ['**/*.{test,spec}.{ts,tsx,js,mjs}'],
      exclude: ['**/node_modules/**', '**/dist/**', ...exclude],
      restoreMocks: true,
      coverage: {
        provider: 'v8',
        reporter: ['text-summary', 'lcov'],
        exclude: ['**/*.d.ts', '**/*.config.*', '**/dist/**', ...coverageExclude],
      },
    },
  };
}

export default sharedTestConfig;
