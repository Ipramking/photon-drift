const PATTERNS = {
  laneShift: 10,
  jump: 14,
  duck: 12,
  slamLand: [22, 16, 12],
  phaseShift: 16,
  shard: 8,
  boostPad: [18, 20, 26],
  phaseShatter: [28, 18, 22],
  closeCall: 15,
  powerup: [18, 24, 24],
  shieldBreak: [35, 25, 45],
  hullDamage: [45, 25, 35],
  phantomHandAppear: [22, 30, 32],
  hyperStart: [30, 20, 45, 20, 55],
  missionComplete: [16, 20, 32],
  crash: [70, 35, 90],
  uiTap: 8,
};

export class HapticsManager {
  constructor(enabled = true) {
    this.enabled = Boolean(enabled);
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
  }

  trigger(kind) {
    if (!this.enabled || typeof navigator === 'undefined') return;
    const pattern = PATTERNS[kind];
    if (!pattern) return;

    // Optional native Android WebView bridge if present when packaged
    try {
      const bridge = typeof window !== 'undefined' ? window.AndroidBridge : null;
      if (bridge && Array.isArray(pattern) && typeof bridge.vibratePattern === 'function') {
        // Full multi-pulse pattern on Android (AUDIT B9), e.g. crash = buzz-pause-buzz.
        bridge.vibratePattern(pattern.join(','));
        return;
      }
      if (bridge && typeof bridge.vibrate === 'function') {
        bridge.vibrate(Array.isArray(pattern) ? pattern[0] : pattern);
        return;
      }
      if (typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore environments without vibration permission
    }
  }

  handleEvents(events) {
    if (!this.enabled || !events || events.length === 0) return;
    // Pick highest-priority haptic event per frame so pulses don't clobber each other
    const priority = [
      'crash',
      'hullDamage',
      'hyperStart',
      'shieldBreak',
      'phantomHandAppear',
      'phaseShatter',
      'boostPad',
      'powerup',
      'slamLand',
      'missionComplete',
      'closeCall',
      'phaseShift',
      'jump',
      'duck',
      'laneShift',
      'shard',
    ];
    for (const p of priority) {
      if (events.some((e) => e.type === p)) {
        this.trigger(p);
        return;
      }
    }
  }
}
