import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { getDb, sanitizeTx, type CompactTx } from './db';

describe('indexeddb storage core', () => {
  it('validates, stores, and retrieves compact transactions', async () => {
    const db = await getDb('test-db-' + Math.random());

    const row: CompactTx = sanitizeTx({
      t: 1733688000,
      k: 0,
      c: 2,
      a: 45000,
      b: 0,
      n: '  sugar  ',
    });

    const id = await db.add('txs', row);
    const saved = await db.get('txs', id);
    expect(saved?.a).toBe(45000);
    expect(saved?.n).toBe('sugar');

    await db.put('meta', 'KES', 'currency');
    expect(await db.get('meta', 'currency')).toBe('KES');

    db.close();
  });

  it('rejects malformed or negative transaction records', () => {
    expect(() =>
      sanitizeTx({ t: 1733688000, k: 0, c: 1, a: -100, b: 0 })
    ).toThrow('ERR_TX_AMOUNT');
  });
});
