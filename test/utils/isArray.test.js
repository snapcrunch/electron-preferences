import { describe, it, expect } from 'vitest';
import { isArray } from '../../src/app/utils/isArray.js';

describe('isArray', () => {
  it('returns true for arrays', () => {
    expect(isArray([])).toBe(true);
    expect(isArray([1, 2, 3])).toBe(true);
  });

  it('returns false for non-arrays', () => {
    expect(isArray(null)).toBe(false);
    expect(isArray(undefined)).toBe(false);
    expect(isArray('hello')).toBe(false);
    expect(isArray(123)).toBe(false);
    expect(isArray({ length: 1 })).toBe(false);
    expect(isArray(true)).toBe(false);
  });
});
