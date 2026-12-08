// Vibration where the browser allows it. iOS Safari has no navigator.vibrate, so on iPhone this does nothing.
export const hapticsSupported = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

export class Haptics {
  constructor(store) { this.store = store; }
  buzz(pattern) {
    if (!hapticsSupported || !this.store.settings.haptics) return;
    try { navigator.vibrate(pattern); } catch (e) { /* ignore */ }
  }
  collect() { this.buzz(8); }
  land(power) { this.buzz(power > 0.8 ? 18 : 10); }
  near() { this.buzz([10, 40, 10]); }
  death() { this.buzz([40, 40, 90]); }
  best() { this.buzz([20, 40, 20, 40, 70]); }
}
