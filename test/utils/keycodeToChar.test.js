import { describe, it, expect } from 'vitest';
import keycodeToChar from '../../src/app/utils/keycodeToChar.js';

describe('keycodeToChar', () => {
  it('maps common control, modifier, navigation, and alphanumeric key codes', () => {
    expect(keycodeToChar[8]).toBe('Backspace');
    expect(keycodeToChar[13]).toBe('Enter');
    expect(keycodeToChar[16]).toBe('Shift');
    expect(keycodeToChar[17]).toBe('Ctrl');
    expect(keycodeToChar[18]).toBe('Alt');
    expect(keycodeToChar[32]).toBe('Space');
    expect(keycodeToChar[46]).toBe('Delete');
    expect(keycodeToChar[48]).toBe('0');
    expect(keycodeToChar[65]).toBe('A');
    expect(keycodeToChar[90]).toBe('Z');
    expect(keycodeToChar[112]).toBe('F1');
    expect(keycodeToChar[123]).toBe('F12');
  });
});
