import { defineConfig, globalIgnores } from 'eslint/config';
import js from '@eslint/js';
import globals from 'globals';
import { flatConfigs as importX } from 'eslint-plugin-import-x';
import mocha from 'eslint-plugin-mocha';
import n from 'eslint-plugin-n';
import promise from 'eslint-plugin-promise';
import prettierConfig from 'eslint-config-prettier/flat';

export default defineConfig([
  globalIgnores(['coverage/']),

  {
    linterOptions: {
      reportUnusedDisableDirectives: 'error',
      reportUnusedInlineConfigs: 'error',
    },
  },

  js.configs.recommended,
  importX.recommended,

  {
    rules: {
      'no-use-before-define': ['error', { functions: false }],
      'prefer-const': 'error',
      'no-var': 'error',
      'object-shorthand': 'error',
      'import-x/no-unresolved': ['error', { commonjs: true }],
      // Always check against the root package.json (test/ has its own for "type": "module")
      'import-x/no-extraneous-dependencies': ['error', { packageDir: import.meta.dirname }],
    },
  },

  // Library code (CommonJS, published as is)
  {
    files: ['src/**/*.js', 'index.js'],
    extends: [n.configs['flat/recommended-script'], promise.configs['flat/recommended']],
    rules: {
      'import-x/no-extraneous-dependencies': [
        'error',
        { devDependencies: false, optionalDependencies: false, packageDir: import.meta.dirname },
      ],
      // The public API supports both callbacks and promises on purpose
      'promise/no-callback-in-promise': 'off',
    },
  },
  {
    // Babel used to add this when building lib/; keep the same runtime semantics
    files: ['src/**/*.js'],
    rules: {
      strict: ['error', 'global'],
    },
  },

  // Tests (native ES modules via test/package.json, run with mocha)
  {
    files: ['test/**/*.js'],
    extends: [mocha.configs.recommended],
    languageOptions: {
      sourceType: 'module',
      globals: { ...globals.node, ...globals.mocha },
    },
    rules: {
      // mocha's `this` context and arrow-free style aren't used in this suite
      'mocha/no-mocha-arrows': 'off',
    },
  },

  // Tooling config files
  {
    files: ['*.mjs'],
    languageOptions: { globals: globals.node },
  },

  // Must stay last: turns off rules that conflict with Prettier
  prettierConfig,
]);
