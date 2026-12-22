import { expect, test } from 'vitest';
import de from '../../src/i18n/de.json';
import en from '../../src/i18n/en.json';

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
