import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import debounce from '../../src/app/utils/debounce.js';

describe('debounce', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('delays invocation until after the specified delay', () => {
    const fn = vi.fn();
    const debounced = debounce(fn, 150);

    debounced('a', 'b');
    expect(fn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(149);
    expect(fn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith('a', 'b');
  });

  it('resets the timer on rapid consecutive calls and only uses the latest arguments', () => {
    const fn = vi.fn();
    const debounced = debounce(fn, 100);

    debounced(1);
    vi.advanceTimersByTime(50);
    debounced(2);
    vi.advanceTimersByTime(50);
    debounced(3);

    expect(fn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(3);
  });

  it('preserves the `this` context of the call', () => {
    const receiver = {
      value: 42,
      fn: vi.fn(function () {
        return this.value;
      }),
    };
    receiver.debounced = debounce(receiver.fn, 50);

    receiver.debounced();
    vi.advanceTimersByTime(50);

    expect(receiver.fn).toHaveBeenCalledTimes(1);
    expect(receiver.fn.mock.instances[0]).toBe(receiver);
  });

  it('cancels a pending invocation when called with { abort: true }', () => {
    const fn = vi.fn();
    const debounced = debounce(fn, 100);

    debounced('payload');
    vi.advanceTimersByTime(50);
    debounced({ abort: true });
    vi.advanceTimersByTime(200);

    expect(fn).not.toHaveBeenCalled();
  });
});
