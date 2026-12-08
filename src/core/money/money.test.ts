import { describe, it, expect } from 'vitest';
import { toMinorUnits, addMoney, subtractMoney, formatMoney } from './money';

describe('money core', () => {
  it('converts decimal strings safely without float drift', () => {
    expect(toMinorUnits('19.99')).toBe(1999);
    expect(toMinorUnits('1,250.5')).toBe(125050);
    expect(toMinorUnits('500')).toBe(50000);
    expect(toMinorUnits('-12.34')).toBe(-1234);
  });

  it('rejects invalid or oversized amounts', () => {
    expect(() => toMinorUnits('abc')).toThrow('ERR_MONEY_INVALID');
    expect(() => toMinorUnits('10.999')).toThrow('ERR_MONEY_INVALID');
    expect(() => toMinorUnits('9999999999999')).toThrow('ERR_MONEY_INVALID');
  });

  it('adds and subtracts exact integers', () => {
    const a = toMinorUnits('0.10');
    const b = toMinorUnits('0.20');
    expect(addMoney(a, b)).toBe(30);
    expect(subtractMoney(b, a)).toBe(10);
  });

  it('formats cleanly for elders', () => {
    expect(formatMoney(50000, 'KES')).toBe('KES 500');
    expect(formatMoney(125050, 'KES')).toBe('KES 1,250.50');
    expect(formatMoney(-25000, 'KES')).toBe('-KES 250');
  });
});
