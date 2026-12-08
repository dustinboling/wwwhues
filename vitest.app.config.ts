import { defineConfig } from 'vitest/config'

// Test runner config for the Vike SPA (verify:app). Explicit --config in
// the test:app scripts so vitest never loads the app's vite.config.mts
// (vike + cloudflare plugins have no business in unit tests).
export default defineConfig({
  esbuild: {
    // Match tsconfig.app.json (react-jsx): without this, esbuild falls
    // back to the root tsconfig's preserve/classic JSX and any test
    // importing a .tsx module fails with "React is not defined".
    jsx: 'automatic',
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
})
