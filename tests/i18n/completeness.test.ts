import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import de from '../../src/i18n/de.json';
import { TOPICS } from '../../src/core/generate';
import { TEST_KINDS } from '../../src/core/testplan';
import { FINDING_VARIANTS } from '../../src/core/verify';
import en from '../../src/i18n/en.json';
import { TERMS } from '../../src/ui/Terms';

function flatten(node: object, prefix = ''): [string, unknown][] {
  return Object.entries(node).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null
      ? flatten(value, `${prefix}${key}.`)
      : [[`${prefix}${key}`, value] as [string, unknown]],
  );
}

const keys = (node: object) => flatten(node).map(([key]) => key).sort();

test('English and German have the same keys', () => {
  expect(keys(de)).toEqual(keys(en));
});

test.each([
  ['en', en],
  ['de', de],
])('%s has no empty texts', (_language, texts) => {
  const empty = flatten(texts).filter(([, value]) => typeof value !== 'string' || value.trim() === '');
  expect(empty).toEqual([]);
});

const sources = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file))
  .map((file) => readFileSync(`src/${file}`, 'utf8'))
  .join('\n');

test('every key in the code exists', () => {
  const used = [...sources.matchAll(/\bt\(\s*'([^']+)'/g)].map((match) => match[1]!);
  expect(used.length).toBeGreaterThan(50);
  expect(used.filter((key) => !keys(en).includes(key))).toEqual([]);
});

test('every validation message has a text', () => {
  const schema = readFileSync('src/core/model/schema.ts', 'utf8');
  const codes = [...schema.matchAll(/, '([a-z]+[A-Z]\w*|required)'\)/g)].map((match) => match[1]!);
  expect(codes.length).toBeGreaterThan(10);
  // Ids and port names are not typed in by the user.
  const missing = new Set(codes.filter((code) => !Object.keys(en.errors).includes(code)));
  expect([...missing].sort()).toEqual(['invalidId', 'invalidPort']);
});

test('every finding has a title, an explanation, a message and a fix', () => {
  const needed = Object.entries(FINDING_VARIANTS).flatMap(([code, variants]) => [
    `checks.${code}.title`,
    `checks.${code}.explain`,
    ...variants.flatMap((variant) => [`checks.${code}.${variant}.message`, `checks.${code}.${variant}.fix`]),
  ]);
  const existing = keys({ checks: en.checks });
  expect(existing).toEqual(needed.sort());
});

test('the terms of every step are explained', () => {
  const needed = Object.entries(TERMS).flatMap(([step, terms]) =>
    terms.flatMap((term) => [`terms.${step}.${term}.name`, `terms.${step}.${term}.text`]),
  );
  expect(keys({ terms: en.terms })).toEqual(needed.sort());
});

test('every kind of test has a name and help', () => {
  expect(Object.keys(en.test.kind).sort()).toEqual([...TEST_KINDS].sort());
  expect(Object.keys(en.test.help).sort()).toEqual([...TEST_KINDS].sort());
});

test('both languages use the same placeholders', () => {
  const placeholders = (node: object) =>
    flatten(node).map(([key, text]) => `${key}: ${[...new Set(String(text).match(/{{\w+}}/g))].sort().join(' ')}`);
  expect(placeholders(de).sort()).toEqual(placeholders(en).sort());
});

test('every configuration block is explained', () => {
  expect(Object.keys(en.explain).sort()).toEqual([...TOPICS].sort());
  for (const { title, text } of [...Object.values(en.explain), ...Object.values(de.explain)]) {
    expect(title).not.toBe('');
    expect(text.length).toBeGreaterThan(40);
  }
});
