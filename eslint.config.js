import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const uiImports = {
  group: ['**/ui', '**/ui/**', '**/i18n', '**/i18n/**', 'react', 'react-dom', 'react-dom/**', 'react-i18next'],
  message: 'src/core is pure logic and must not depend on the UI.',
};

const generatorImports = {
  group: ['**/generate', '**/generate/**'],
  message: 'The verifier must stay independent, so no other core module may import the generator.',
};

export default defineConfig(
  globalIgnores(['dist', 'coverage']),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [uiImports] }],
    },
  },
  {
    // Covers every core module, not only verify and parse. Otherwise the
    // generator could reach them indirectly through a shared module.
    files: ['src/core/**/*.ts'],
    ignores: ['src/core/generate/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [uiImports, generatorImports] }],
      'no-restricted-syntax': [
        'error',
        { selector: 'ImportExpression', message: 'Dynamic imports would bypass the import rules.' },
      ],
    },
  },
);
