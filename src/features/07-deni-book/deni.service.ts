import { eventBus } from '../../core/events/eventBus';
import type { Lang } from '../../core/i18n/dict';
import { logEvent } from '../../core/logger/logger';
import { addMoney, formatMoney, subtractMoney, toMinorUnits } from '../../core/money/money';
import { getDb, sanitizeTx } from '../../core/storage/db';

export interface DeniLog {
  id: number;
  cid: number;
  t: number;
  k: 0 | 1;
  a: number;
  m: 0 | 1;
  due?: number;
  n?: string;
}

export interface CustomerSummary {
  id: number;
  name: string;
  phone?: string;
  owedMinor: number;
  isOverdue: boolean;
  logs: DeniLog[];
}

export interface DeniOverview {
  totalOwedMinor: number;
  overdueCount: number;
  customers: CustomerSummary[];
}

export function formatKenyaWaPhone(raw?: string): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^\d+]/g, '');
  if (/^\+254[17]\d{8}$/.test(digits)) return digits.slice(1);
  if (/^254[17]\d{8}$/.test(digits)) return digits;
  if (/^0[17]\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  return null;
}

export function buildWhatsappReminderUrl(
  name: string,
  phone: string | undefined,
  owedMinor: number,
  lang: Lang = 'en'
): string | null {
  const waPhone = formatKenyaWaPhone(phone);
  if (!waPhone || owedMinor <= 0) return null;
  const amountText = formatMoney(owedMinor, 'KES');
  const msg =
    lang === 'sw'
      ? `Habari ${name}, ukumbusho mzuri tu kuwa salio lako la duka ni ${amountText}. Asante.`
      : `Hello ${name}, a polite reminder that your shop balance is ${amountText}. Thank you.`;
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
}

export async function addCustomer(
  nameInput: string,
  phoneInput?: string,
  bucket: 0 | 1 = 0,
  dbName?: string
): Promise<number> {
  const name = nameInput.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 60);
  if (!name) throw new Error('ERR_DENI_NAME');
  const phone = phoneInput?.replace(/[^\d+\s-]/g, '').trim().slice(0, 18) || undefined;

  const db = await getDb(dbName);
  try {
    const id = await db.add('customers', {
      name,
      phone,
      b: bucket,
      created: Math.floor(Date.now() / 1000),
    });
    logEvent('INFO', 'DENI_CUST_ADD', `id=${id}`);
    return id;
  } finally {
    db.close();
  }
}

export async function recordDeniEntry(
  input: {
    customerId: number;
    kind: 0 | 1;
    amountInput: string;
    method?: 0 | 1;
    dueDateStr?: string;
    note?: string;
  },
  dbName?: string
): Promise<{ logId: number; linkedTxId?: number }> {
  const amountMinor = toMinorUnits(input.amountInput);
  if (amountMinor <= 0) throw new Error('ERR_DENI_AMOUNT');

  const now = Math.floor(Date.now() / 1000);
  const method = input.method ?? 0;
  const cleanNote = input.note?.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 80) || undefined;

  let due: number | undefined;
  if (input.kind === 0 && input.dueDateStr) {
    const parsed = new Date(`${input.dueDateStr}T23:59:59`);
    if (!Number.isNaN(parsed.getTime())) due = Math.floor(parsed.getTime() / 1000);
  }

  const db = await getDb(dbName);
  try {
    const tx = db.transaction(['customers', 'deni_logs', 'txs'], 'readwrite');
    const cust = await tx.objectStore('customers').get(input.customerId);
    if (!cust) throw new Error('ERR_DENI_CUSTOMER');

    const logId = await tx.objectStore('deni_logs').add({
      cid: input.customerId,
      t: now,
      k: input.kind,
      a: amountMinor,
      m: method,
      due,
      n: cleanNote,
    });

    let linkedTxId: number | undefined;
    if (input.kind === 1) {
      const txRow = sanitizeTx({
        t: now,
        k: 1,
        c: 12, // Debt Paid Back
        a: amountMinor,
        b: cust.b,
        m: method,
        n: `Deni paid: ${cust.name}`.slice(0, 120),
      });
      linkedTxId = await tx.objectStore('txs').add(txRow);
    }

    await tx.done;
    logEvent('INFO', 'DENI_LOG_OK', `k=${input.kind},m=${method}`);
    if (input.kind === 1) eventBus.emit('tx:added', { kind: 1, bucket: cust.b });
    return { logId, linkedTxId };
  } finally {
    db.close();
  }
}

export async function undoDeniEntry(
  logId: number,
  linkedTxId?: number,
  dbName?: string
): Promise<void> {
  const db = await getDb(dbName);
  try {
    const tx = db.transaction(['deni_logs', 'txs'], 'readwrite');
    await tx.objectStore('deni_logs').delete(logId);
    if (linkedTxId) {
      const existing = await tx.objectStore('txs').get(linkedTxId);
      if (existing && !existing.d) {
        existing.d = Math.floor(Date.now() / 1000);
        await tx.objectStore('txs').put(existing);
      }
    }
    await tx.done;
    logEvent('INFO', 'DENI_UNDO', `id=${logId}`);
  } finally {
    db.close();
  }
}

export async function getDeniOverview(
  bucket: 0 | 1 = 0,
  dbName?: string,
  nowSec = Math.floor(Date.now() / 1000)
): Promise<DeniOverview> {
  const db = await getDb(dbName);
  try {
    const customers = (await db.getAll('customers')).filter(
      (c): c is typeof c & { id: number } => typeof c.id === 'number' && c.b === bucket
    );
    const allLogs = (await db.getAll('deni_logs')).filter(
      (l): l is DeniLog => typeof l.id === 'number'
    );

    let totalOwedMinor = 0;
    let overdueCount = 0;

    const summaries: CustomerSummary[] = customers.map((c) => {
      const logs = allLogs.filter((l) => l.cid === c.id).sort((a, b) => a.t - b.t);
      let owed = 0;
      let hasOverdueDue = false;
      for (const l of logs) {
        owed = l.k === 0 ? addMoney(owed, l.a) : subtractMoney(owed, l.a);
        if (l.k === 0 && l.due && l.due < nowSec) hasOverdueDue = true;
      }
      const isOverdue = owed > 0 && hasOverdueDue;
      if (owed > 0) totalOwedMinor = addMoney(totalOwedMinor, owed);
      if (isOverdue) overdueCount += 1;

      return { id: c.id, name: c.name, phone: c.phone, owedMinor: owed, isOverdue, logs: [...logs].reverse() };
    });

    summaries.sort((a, b) => b.owedMinor - a.owedMinor || a.name.localeCompare(b.name));
    return { totalOwedMinor, overdueCount, customers: summaries };
  } finally {
    db.close();
  }
}
