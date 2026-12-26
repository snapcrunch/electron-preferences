import { describe, it, expect } from 'vitest';
import { newGuid } from '../../src/app/utils/newGuid.js';

describe('newGuid', () => {
  it('returns a string in 8-4-4-4-12 hexadecimal format', () => {
    const guid = newGuid();
    expect(guid).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
    );
  });

  it('generates distinct values across repeated calls', () => {
    const guids = new Set(Array.from({ length: 50 }, () => newGuid()));
    expect(guids.size).toBe(50);
  });
});
