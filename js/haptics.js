// Vibration where the browser allows it. iOS Safari has no navigator.vibrate, so on iPhone this does nothing.
export const hapticsSupported = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

export class Haptics {
  constructor(store) { this.store = store; }
  buzz(pattern) {
    if (!hapticsSupported || !this.store.settings.haptics) return;
    try { navigator.vibrate(pattern); } catch (e) { /* ignore */ }
  }
  graze(grade) { this.buzz(grade === 'perfect' ? [12, 30, 12] : 8); }
  tier() { this.buzz([14, 30, 14, 30, 40]); }
  land(power) { this.buzz(power > 0.8 ? 18 : 10); }
  death() { this.buzz([40, 40, 90]); }
  best() { this.buzz([20, 40, 20, 40, 70]); }
}
