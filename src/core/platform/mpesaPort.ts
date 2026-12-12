import { Capacitor, registerPlugin } from '@capacitor/core';

export interface NativeMpesaItem {
  code: string;
  raw: string;
  t: number;
}

interface MpesaBridgePlugin {
  isEnabled(): Promise<{ enabled: boolean }>;
  openNotificationAccess(): Promise<void>;
  openBatterySettings(): Promise<void>;
  drainQueue(): Promise<{ items: NativeMpesaItem[] }>;
}

const MpesaBridge = registerPlugin<MpesaBridgePlugin>('MpesaBridge');

export const mpesaPort = {
  isNativeAndroid(): boolean {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  },

  async isEnabled(): Promise<boolean> {
    if (!this.isNativeAndroid()) return false;
    try {
      const res = await MpesaBridge.isEnabled();
      return Boolean(res?.enabled);
    } catch {
      return false;
    }
  },

  async openNotificationAccess(): Promise<void> {
    if (!this.isNativeAndroid()) return;
    await MpesaBridge.openNotificationAccess();
  },

  async openBatterySettings(): Promise<void> {
    if (!this.isNativeAndroid()) return;
    await MpesaBridge.openBatterySettings();
  },

  async drainQueue(): Promise<NativeMpesaItem[]> {
    if (!this.isNativeAndroid()) return [];
    try {
      const res = await MpesaBridge.drainQueue();
      return Array.isArray(res?.items) ? res.items : [];
    } catch {
      return [];
    }
  },
};
