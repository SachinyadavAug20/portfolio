import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

/* The React Compiler rules (purity, refs, set-state-in-effect, …) ship with
   react-hooks v7's `recommended` preset. They are advisory here: this codebase
   predates them and is not compiled by React Compiler, so they run as warnings
   (visible in `npm run lint`, but not blocking CI) until the components are
   migrated. Everything else stays an error. */
const REACT_COMPILER_RULES = [
  'react-hooks/purity',
  'react-hooks/refs',
  'react-hooks/immutability',
  'react-hooks/set-state-in-effect',
  'react-hooks/preserve-manual-memoization',
  'react-hooks/component-hook-factories',
  'react-hooks/globals',
  'react-hooks/error-boundaries',
]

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
      globals: globals.browser,
    },
    rules: {
      /* `_`-prefixed params/vars are intentionally unused (callback arity,
         React Refresh's component signature, …) */
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          args: 'after-used',
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
      ...Object.fromEntries(REACT_COMPILER_RULES.map((rule) => [rule, 'warn'])),
    },
  },
])
