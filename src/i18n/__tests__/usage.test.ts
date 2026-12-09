/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import en from '../en.json';
import ru from '../ru.json';

const root = join(process.cwd(), 'src');
const staticKey = /\bt\(\s*'([^']+)'/g;

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry: string) => {
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) {
      return sourceFiles(full);
    }
    return /\.(ts|tsx)$/.test(entry) && !full.includes('i18n') ? [full] : [];
  });
}

function hasText(value: unknown): boolean {
  if (typeof value === 'string') {
    return value.length > 0;
  }
  if (Array.isArray(value)) {
    return value.length > 0 && value.every((item) => typeof item === 'string' && item.length > 0);
  }
  if (value && typeof value === 'object') {
    return Object.keys(value).length > 0;
  }
  return false;
}

function lookup(source: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((current, part) => {
    if (!current || typeof current !== 'object') {
      return undefined;
    }
    return (current as Record<string, unknown>)[part];
  }, source);
}

describe('i18n usage', () => {
  const used = new Set<string>();
  for (const file of sourceFiles(root)) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(staticKey)) {
      if (match[1]) {
        used.add(match[1]);
      }
    }
  }

  it('finds translation calls in the source', () => {
    expect(used.size).toBeGreaterThan(50);
  });

  it.each([...used].sort())('resolves %s in russian and english', (key) => {
    expect(hasText(lookup(ru, key))).toBe(true);
    expect(hasText(lookup(en, key))).toBe(true);
  });

  it('keeps every scanned file inside the source tree', () => {
    for (const file of sourceFiles(root)) {
      expect(relative(process.cwd(), file).startsWith('src')).toBe(true);
    }
  });
});
