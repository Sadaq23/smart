export interface CategoryItem {
  id: number;
  label: string;
  kind: 0 | 1;
  bucket: 0 | 1;
}

export const CATEGORIES: readonly CategoryItem[] = [
  // BUSINESS (bucket = 0) - Money Out
  { id: 1, label: 'Stock / Goods', kind: 0, bucket: 0 },
  { id: 2, label: 'Transport', kind: 0, bucket: 0 },
  { id: 3, label: 'Rent & Bills', kind: 0, bucket: 0 },
  { id: 4, label: 'Staff / Labor', kind: 0, bucket: 0 },
  { id: 5, label: 'Supplier', kind: 0, bucket: 0 },
  { id: 6, label: 'Other Paid', kind: 0, bucket: 0 },

  // BUSINESS (bucket = 0) - Money In
  { id: 11, label: 'Shop Sales', kind: 1, bucket: 0 },
  { id: 12, label: 'Debt Paid Back', kind: 1, bucket: 0 },
  { id: 13, label: 'Other Income', kind: 1, bucket: 0 },

  // PERSONAL (bucket = 1) - Money Out
  { id: 21, label: 'Food & Home', kind: 0, bucket: 1 },
  { id: 22, label: 'Medical', kind: 0, bucket: 1 },
  { id: 23, label: 'Family & School', kind: 0, bucket: 1 },
  { id: 24, label: 'Transport', kind: 0, bucket: 1 },
  { id: 25, label: 'Airtime & Bills', kind: 0, bucket: 1 },
  { id: 26, label: 'Other Personal', kind: 0, bucket: 1 },

  // PERSONAL (bucket = 1) - Money In
  { id: 31, label: 'Salary / Pay', kind: 1, bucket: 1 },
  { id: 32, label: 'Profit Taken', kind: 1, bucket: 1 },
  { id: 33, label: 'Gift / Other In', kind: 1, bucket: 1 },
] as const;

export function getCategories(kind: 0 | 1, bucket: 0 | 1): CategoryItem[] {
  return CATEGORIES.filter((cat) => cat.kind === kind && cat.bucket === bucket);
}

export function isValidCategory(id: number, kind: 0 | 1, bucket: 0 | 1): boolean {
  return CATEGORIES.some(
    (cat) => cat.id === id && cat.kind === kind && cat.bucket === bucket
  );
}

export function getCategoryLabel(id: number): string {
  return CATEGORIES.find((cat) => cat.id === id)?.label ?? 'Other';
}
