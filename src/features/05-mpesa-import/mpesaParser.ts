import { toMinorUnits } from '../../core/money/money';

export interface ParsedMpesa {
  code: string;
  kind: 0 | 1;
  amountMinor: number;
  feeMinor: number;
  party: string;
  suggestedCategoryId: number;
}

const MAX_SMS_LENGTH = 2000;

function extractFeeMinor(sms: string): number {
  const m = sms.match(/Transaction\s+cost[,:]?\s*(?:Ksh|KES)\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (!m?.[1]) return 0;
  try {
    const val = toMinorUnits(m[1]);
    return val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

function cleanParty(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[.\s]+$/, '')
    .trim()
    .slice(0, 60);
}

function guessCategory(kind: 0 | 1, bucket: 0 | 1, party: string, sms: string): number {
  const text = `${party} ${sms}`.toUpperCase();

  if (kind === 1) {
    if (bucket === 0) return 11; // Shop Sales
    if (/SALARY|PAYROLL|WAGE/.test(text)) return 31; // Salary / Pay
    return 33; // Gift / Other In
  }

  // Money Out smart guesses
  if (/AIRTIME|SAFARICOM|BUNDLES/.test(text)) {
    return bucket === 0 ? 3 : 25;
  }
  if (/KPLC|KENYA POWER|WATER|ZUKU|DSTV|GOTV|RENT/.test(text)) {
    return bucket === 0 ? 3 : 25; // Rent & Bills / Airtime & Bills
  }
  if (/PHARMACY|HOSPITAL|CLINIC|CHEMIST|MEDICAL/.test(text)) {
    return bucket === 0 ? 6 : 22; // Medical in Personal
  }
  if (/NAIVAS|QUICKMART|CARREFOUR|CLEANSHELF|SUPERMARKET|WHOLESALE|HARDWARE/.test(text)) {
    return bucket === 0 ? 1 : 21; // Stock in Business / Food & Home in Personal
  }
  if (/UBER|BOLT|MATATU|FUEL|TOTAL|SHELL|RUBIS|TRANSPORT/.test(text)) {
    return bucket === 0 ? 2 : 24; // Transport
  }
  if (/WITHDRAW/.test(text)) {
    return bucket === 0 ? 6 : 26;
  }
  return bucket === 0 ? 5 : 26; // Supplier in Business / Other Personal
}

export function parseMpesaSms(rawSms: string, bucket: 0 | 1): ParsedMpesa {
  const sms = rawSms.trim();
  if (!sms || sms.length > MAX_SMS_LENGTH) {
    throw new Error('ERR_MPESA_UNRECOGNIZED');
  }
  if (!/Confirmed/i.test(sms) || !/(?:Ksh|KES)/i.test(sms)) {
    throw new Error('ERR_MPESA_UNRECOGNIZED');
  }

  const codeMatch = sms.match(/^\s*([A-Z0-9]{10})\s+Confirmed\b/i);
  const code = codeMatch?.[1] ? codeMatch[1].toUpperCase() : 'MPESA';
  const feeMinor = extractFeeMinor(sms);

  let kind: 0 | 1 | null = null;
  let amountStr = '';
  let party = '';

  const rxReceived = sms.match(
    /received\s+(?:Ksh|KES)\s*([\d,]+(?:\.\d{1,2})?)\s+from\s+(.+?)(?:\s+on\s+\d|$)/i
  );
  const rxSent = sms.match(
    /(?:Ksh|KES)\s*([\d,]+(?:\.\d{1,2})?)\s+sent\s+to\s+(.+?)(?:\s+on\s+\d|$)/i
  );
  const rxPaid = sms.match(
    /(?:Ksh|KES)\s*([\d,]+(?:\.\d{1,2})?)\s+paid\s+to\s+(.+?)(?:\s+(?:for\s+account|on)\s+\S|$)/i
  );
  const rxWithdraw = sms.match(
    /Withdraw\s+(?:Ksh|KES)\s*([\d,]+(?:\.\d{1,2})?)\s+from\s+(.+?)(?:\s+New\s+M-PESA|\s+on\s+\d|$)/i
  );
  const rxAirtime = sms.match(
    /bought\s+(?:Ksh|KES)\s*([\d,]+(?:\.\d{1,2})?)\s+of\s+airtime/i
  );

  if (rxReceived?.[1] && rxReceived[2]) {
    kind = 1;
    amountStr = rxReceived[1];
    party = cleanParty(rxReceived[2]);
  } else if (rxSent?.[1] && rxSent[2]) {
    kind = 0;
    amountStr = rxSent[1];
    party = cleanParty(rxSent[2]);
  } else if (rxPaid?.[1] && rxPaid[2]) {
    kind = 0;
    amountStr = rxPaid[1];
    party = cleanParty(rxPaid[2]);
  } else if (rxWithdraw?.[1] && rxWithdraw[2]) {
    kind = 0;
    amountStr = rxWithdraw[1];
    party = `Cash Withdraw: ${cleanParty(rxWithdraw[2])}`;
  } else if (rxAirtime?.[1]) {
    kind = 0;
    amountStr = rxAirtime[1];
    party = 'Airtime Purchase';
  }

  if (kind === null || !amountStr) {
    throw new Error('ERR_MPESA_UNRECOGNIZED');
  }

  const amountMinor = toMinorUnits(amountStr);
  if (amountMinor <= 0) {
    throw new Error('ERR_MPESA_UNRECOGNIZED');
  }

  return {
    code,
    kind,
    amountMinor,
    feeMinor,
    party,
    suggestedCategoryId: guessCategory(kind, bucket, party, sms),
  };
}
