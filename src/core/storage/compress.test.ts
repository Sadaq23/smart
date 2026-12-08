import { describe, it, expect } from 'vitest';
import { compressText, decompressText } from './compress';

describe('gzip compression core', () => {
  it('compresses and restores ledger data accurately', async () => {
    const sample = JSON.stringify(
      Array.from({ length: 100 }, (_, i) => [1733688000 + i, 0, 1, 50000, 0, 'stock'])
    );
    const compressed = await compressText(sample);
    const restored = await decompressText(compressed);

    expect(restored).toBe(sample);
    expect(compressed.byteLength).toBeLessThan(sample.length / 3);
  });
});
