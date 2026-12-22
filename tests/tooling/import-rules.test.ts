import { ESLint } from 'eslint';
import { describe, expect, test } from 'vitest';

const eslint = new ESLint();

async function violations(filePath: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath });
  return result?.messages.map((message) => message.ruleId) ?? [];
}

describe('import rules', () => {
  test.each(['verify', 'parse', 'model'])('%s must not import the generator', async (module) => {
    const file = `src/core/${module}/example.ts`;
    expect(await violations(file, "export * from '../generate';\n")).toContain('no-restricted-imports');
    expect(await violations(file, "export * from '../generate/router';\n")).toContain('no-restricted-imports');
    expect(await violations(file, "export const load = () => import('../generate');\n")).toContain(
      'no-restricted-syntax',
    );
  });

  test('verify may import the model', async () => {
    expect(await violations('src/core/verify/example.ts', "export * from '../model';\n")).toEqual([]);
  });

  test('core must not import React', async () => {
    expect(await violations('src/core/generate/example.ts', "export * from 'react';\n")).toContain(
      'no-restricted-imports',
    );
  });
});
