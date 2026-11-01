import { defineConfig } from 'vitest/config'

// Scenario tests for the conversation engine. They run in Node, call no services and spend nothing.
export default defineConfig({
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
})
