import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      // The choreography engine steers React from effects on purpose: a timed runner advances
      // each act, a media-query listener mirrors the system motion/theme setting, and a scroll
      // offset resets when Assisa moves. Reproduced as written, so the newer advisory rule
      // (react-hooks 7.1's set-state-in-effect) is off rather than the behaviour being rewritten.
      'react-hooks/set-state-in-effect': 'off',
    },
  },
])
