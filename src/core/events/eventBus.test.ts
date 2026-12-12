import { describe, it, expect, vi } from 'vitest';
import { eventBus } from './eventBus';

describe('core eventBus', () => {
  it('subscribes, emits typed events, and unsubscribes cleanly', () => {
    const fn = vi.fn();
    const off = eventBus.on('tx:added', fn);
    eventBus.emit('tx:added', { kind: 1, bucket: 0 });
    expect(fn).toHaveBeenCalledWith({ kind: 1, bucket: 0 });
    off();
    eventBus.emit('tx:added', { kind: 0, bucket: 0 });
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
