export function toMinorUnits(input: string | number): number {
  const cleaned = String(input).replace(/,/g, '').trim();
  if (!/^-?\d{1,12}(\.\d{1,2})?$/.test(cleaned)) {
    throw new Error('ERR_MONEY_INVALID');
  }

  const isNeg = cleaned.startsWith('-');
  const unsigned = isNeg ? cleaned.slice(1) : cleaned;
  const [whole, frac = ''] = unsigned.split('.');
  const minor = Number(whole) * 100 + Number(frac.padEnd(2, '0'));

  if (!Number.isSafeInteger(minor)) {
    throw new Error('ERR_MONEY_OVERFLOW');
  }
  return isNeg ? -minor : minor;
}

export function fromMinorUnits(minor: number): number {
  return minor / 100;
}

export function addMoney(a: number, b: number): number {
  const sum = a + b;
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || !Number.isSafeInteger(sum)) {
    throw new Error('ERR_MONEY_OVERFLOW');
  }
  return sum;
}

export function subtractMoney(a: number, b: number): number {
  const diff = a - b;
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || !Number.isSafeInteger(diff)) {
    throw new Error('ERR_MONEY_OVERFLOW');
  }
  return diff;
}

export function formatMoney(minor: number, currency = 'KES'): string {
  const safeCurrency = /^[A-Z]{3}$/.test(currency) ? currency : 'KES';
  const sign = minor < 0 ? '-' : '';
  const absMajor = Math.abs(minor) / 100;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(absMajor);
  return `${sign}${safeCurrency} ${formatted}`;
}
