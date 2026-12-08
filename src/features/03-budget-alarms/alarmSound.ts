import { logEvent } from '../../core/logger/logger';

function beepTone(ctx: AudioContext, startOffset: number, freq: number, dur: number): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.25, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + startOffset + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + dur);
}

export function playBudgetAlert(level: 'warn' | 'alarm'): void {
  if (typeof window === 'undefined') return;

  try {
    if (level === 'alarm' && navigator.vibrate) {
      navigator.vibrate([300, 120, 300, 120, 400]);
    } else if (level === 'warn' && navigator.vibrate) {
      navigator.vibrate(150);
    }
  } catch {
    // Ignore vibration errors on desktop browsers
  }

  try {
    if (!window.AudioContext) return;
    const ctx = new window.AudioContext();
    if (level === 'warn') {
      beepTone(ctx, 0, 660, 0.2);
    } else {
      beepTone(ctx, 0, 880, 0.22);
      beepTone(ctx, 0.28, 880, 0.22);
      beepTone(ctx, 0.56, 980, 0.35);
    }
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1500);
  } catch {
    logEvent('WARN', 'SLICE3_AUDIO_BLOCKED');
  }
}
