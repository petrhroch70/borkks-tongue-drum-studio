import { describe, expect, it } from 'vitest';
import cs from '../../locales/cs.json';
import en from '../../locales/en.json';

function flattenKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...flattenKeys(value as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

function collectEmptyStrings(obj: Record<string, unknown>, prefix = ''): string[] {
  const empty: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      empty.push(...collectEmptyStrings(value as Record<string, unknown>, full));
    } else if (typeof value !== 'string' || value.trim().length === 0) {
      empty.push(full);
    }
  }
  return empty;
}

describe('CZ / EN localization 100% key parity', () => {
  it('has identical non-empty translation keys in cs.json and en.json', () => {
    const csKeys = flattenKeys(cs as Record<string, unknown>);
    const enKeys = flattenKeys(en as Record<string, unknown>);

    expect(csKeys.filter((k) => !enKeys.includes(k))).toEqual([]);
    expect(enKeys.filter((k) => !csKeys.includes(k))).toEqual([]);
    expect(collectEmptyStrings(cs as Record<string, unknown>)).toEqual([]);
    expect(collectEmptyStrings(en as Record<string, unknown>)).toEqual([]);
    expect(csKeys.length).toBeGreaterThan(180);
  });
});
