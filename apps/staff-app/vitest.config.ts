import { defineConfig } from 'vitest/config'

// All tests live in tests/ (assistant, guest, request, voice, server), apart from the code they check.
// They run in Node, call no services and spend nothing.
export default defineConfig({
  // The end-to-end conversation runs many turns; a slow laptop needs more than the default 5 s.
  // tests/setup.ts: her varied wording is chosen deterministically (natural.ts).
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 30000, setupFiles: ['tests/setup.ts'] },
})
