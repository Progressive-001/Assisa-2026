import { defineConfig } from 'vitest/config'

// Scenario tests for the conversation engine. They run in Node, call no services and spend nothing.
export default defineConfig({
  // The end-to-end conversation runs many turns; a slow laptop needs more than the default 5 s.
  test: { include: ['src/**/*.test.ts', 'server/**/*.test.ts'], environment: 'node', testTimeout: 30000 },
})
