export type Lang = 'en' | 'sw';

const DICT = {
  en: {
    appName: 'Smart Ledger',
    shop: 'My Shop',
    home: 'My Home',
    tabHome: 'Home',
    tabDeni: 'Deni',
    tabStock: 'Stock',
    tabLedger: 'Ledger',
    netToday: 'Net Today',
    cashDrawer: 'Cash Drawer',
    mpesaTotal: 'M-Pesa',
    moneyIn: '+ Money In',
    moneyOut: '- Money Out',
    undo: 'Undo',
    settings: 'Settings',
    back: 'Back',
    cash: 'Cash',
    mpesa: 'M-Pesa',
    trashTitle: '7-Day Trash (Deleted Items)',
    restore: 'Restore',
  },
  sw: {
    appName: 'Daftari Rahisi',
    shop: 'Duka Langu',
    home: 'Nyumbani',
    tabHome: 'Mwanzo',
    tabDeni: 'Deni',
    tabStock: 'Bidhaa',
    tabLedger: 'Daftari',
    netToday: 'Faida / Salio Leo',
    cashDrawer: 'Pesa Taslimu',
    mpesaTotal: 'M-Pesa',
    moneyIn: '+ Pesa Ndani',
    moneyOut: '- Matumizi',
    undo: 'Rudisha',
    settings: 'Mipangilio',
    back: 'Rudi',
    cash: 'Taslimu',
    mpesa: 'M-Pesa',
    trashTitle: 'Vitu Vilivyofutwa (Siku 7)',
    restore: 'Rejesha',
  },
} as const;

export type DictKey = keyof typeof DICT.en;

export function t(key: DictKey, lang: Lang = 'en'): string {
  return DICT[lang][key] ?? DICT.en[key];
}
