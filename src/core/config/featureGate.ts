export type ProFeature = 'auto_mpesa' | 'deni_reminders' | 'lite_stock' | 'cloud_backup';

export function isProUnlocked(_feature: ProFeature): boolean {
  return true; // Open during V2 rollout; ready for M-Pesa Pro license check
}
