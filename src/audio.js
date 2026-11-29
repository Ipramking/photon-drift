const PENTATONIC_SEMITONES = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * 3 Euphoric, Joyful & High-Thrill 8-Bar (128-Step) Soundtracks.
 * Optimized for Android WebView: shared persistent filter buses, lean voice count,
 * explicit node cleanup, zero 60Hz AudioParam queue bloat, and burst-safe scheduling.
 */
export const SOUNDTRACKS = {
  neonRush: {
    id: 'neonRush',
    name: 'NEON RUSH',
    desc: 'Euphoric uplifting synthwave & soaring anthem lead',
    bpm: 132,
    chords: [
      { bass: 41, notes: [53, 57, 60, 64] }, // Fmaj7
      { bass: 43, notes: [55, 59, 62, 64] }, // G6
      { bass: 45, notes: [57, 60, 64, 67] }, // Am7
      { bass: 48, notes: [55, 60, 64, 67] }, // Cmaj
    ],
    lead: [
      76, null, 79, null, null, 76, 72, null, 74, null, 76, null, 79, null, null, null,
      79, null, 81, null, null, 79, 76, null, 74, null, 72, null, 74, null, 76, null,
      76, null, 79, null, 84, null, 83, null, 79, null, 76, null, 72, null, 74, null,
      76, null, null, 79, null, null, 81, null, 79, null, 76, null, 72, null, null, null,
    ],
    arpOrder: [0, 1, 2, 3, 2, 3, 1, 2],
  },
  solarEuphoria: {
    id: 'solarEuphoria',
    name: 'SOLAR JOY',
    desc: 'Bright festival future-bass & sparkling sunshine chimes',
    bpm: 136,
    chords: [
      { bass: 43, notes: [55, 59, 62, 66] }, // Gmaj7
      { bass: 45, notes: [57, 61, 64, 69] }, // A
      { bass: 47, notes: [59, 62, 66, 69] }, // Bm7
      { bass: 50, notes: [57, 62, 66, 69] }, // D
    ],
    lead: [
      78, null, 81, null, 83, null, 81, null, 78, null, 74, null, 78, null, 81, null,
      81, null, 85, null, null, 83, 81, null, 78, null, 76, null, 78, null, null, null,
      74, null, 78, null, 81, null, 86, null, 85, null, 81, null, 78, null, 76, null,
      78, null, 81, null, 86, null, null, 85, 81, null, 78, null, 74, null, null, null,
    ],
    arpOrder: [0, 2, 1, 3, 2, 3, 0, 3],
  },
  hyperdrift: {
    id: 'hyperdrift',
    name: 'HYPERDRIFT',
    desc: 'Blazing 142 BPM cyber-racing adrenaline rush',
    bpm: 142,
    chords: [
      { bass: 40, notes: [52, 55, 59, 64] }, // Em
      { bass: 48, notes: [55, 60, 64, 67] }, // C
      { bass: 43, notes: [55, 59, 62, 67] }, // G
      { bass: 45, notes: [54, 57, 62, 66] }, // D/A
    ],
    lead: [
      76, null, 76, 79, null, 83, null, 79, 81, null, 79, null, 76, null, 74, null,
      76, null, 79, null, 84, null, 83, null, 79, null, 76, null, 79, null, null, null,
      83, null, 83, 86, null, 83, null, 79, 81, null, 79, null, 76, null, 79, null,
      81, null, 83, null, 86, null, 88, null, 86, null, 83, null, 81, null, null, null,
    ],
    arpOrder: [0, 1, 2, 3, 3, 2, 1, 2],
  },
  // ---- M7: more tracks, each with its own groove (drums), bass and sounds ----
  rainlight: {
    id: 'rainlight',
    name: 'RAINLIGHT',
    desc: 'Lo-fi night-market house: shuffled hats, warm sub bass, soft keys',
    bpm: 122,
    drums: 'shuffle',
    bassStyle: 'sub',
    bassWave: 'sine',
    arpWave: 'triangle',
    leadWave: 'square',
    chords: [
      { bass: 38, notes: [53, 57, 60, 64] }, // Dm9
      { bass: 43, notes: [53, 55, 59, 62] }, // G7
      { bass: 48, notes: [52, 55, 59, 64] }, // Cmaj7
      { bass: 45, notes: [52, 55, 57, 60] }, // Am7
    ],
    lead: [
      72, null, null, 74, null, 76, null, null, 72, null, null, null, 69, null, 72, null,
      74, null, null, 76, null, 77, null, 76, 74, null, null, null, 71, null, null, null,
      76, null, null, 79, null, 76, null, null, 74, null, 72, null, 74, null, null, null,
      72, null, 69, null, 72, null, 74, null, 76, null, null, null, 72, null, null, null,
    ],
    arpOrder: [0, 2, 1, 3, 2, 1, 3, 0],
  },
  sakuraDrift: {
    id: 'sakuraDrift',
    name: 'SAKURA DRIFT',
    desc: 'Pentatonic plucks and petals over a bright four-on-the-floor',
    bpm: 128,
    drums: 'four',
    bassStyle: 'octave',
    bassWave: 'triangle',
    arpWave: 'triangle',
    arpRate: 1,
    leadWave: 'triangle',
    leadPluck: true,
    chords: [
      { bass: 45, notes: [57, 60, 64, 69] }, // Am
      { bass: 41, notes: [57, 60, 65, 69] }, // F
      { bass: 48, notes: [55, 60, 64, 67] }, // C
      { bass: 43, notes: [55, 59, 62, 67] }, // G
    ],
    lead: [
      81, null, 79, null, 76, null, 79, null, 81, null, 84, null, 81, null, 79, null,
      76, null, 74, null, 72, null, 74, null, 76, null, null, null, 69, null, null, null,
      84, null, 81, null, 79, null, 81, null, 84, null, 86, null, 88, null, 86, null,
      84, null, 81, null, 79, null, 76, null, 74, null, 76, null, null, null, null, null,
    ],
    arpOrder: [0, 1, 2, 3, 2, 1, 0, 2],
  },
  rustRunner: {
    id: 'rustRunner',
    name: 'RUST RUNNER',
    desc: 'Desert-highway half-time: phrygian twang, heavy square bass',
    bpm: 126,
    drums: 'half',
    bassStyle: 'octave',
    bassWave: 'square',
    arpWave: 'sawtooth',
    leadWave: 'sawtooth',
    chords: [
      { bass: 40, notes: [52, 55, 59, 64] }, // Em
      { bass: 41, notes: [53, 57, 60, 65] }, // F
      { bass: 40, notes: [52, 55, 59, 64] }, // Em
      { bass: 38, notes: [50, 54, 57, 62] }, // D
    ],
    lead: [
      76, null, 77, null, 76, null, null, 74, 72, null, null, null, 71, null, 72, null,
      76, null, 77, null, 79, null, 77, null, 76, null, null, null, null, null, null, null,
      88, null, 89, null, 88, null, 86, null, 84, null, 83, null, 84, null, 86, null,
      88, null, null, 86, 84, null, 83, null, 81, null, 79, null, 76, null, null, null,
    ],
    arpOrder: [0, 0, 2, 1, 0, 3, 2, 1],
  },
  stormBreaker: {
    id: 'stormBreaker',
    name: 'STORM BREAKER',
    desc: 'Dark drum & bass: broken beats, rolling bass, thunder pads',
    bpm: 140,
    drums: 'breaks',
    bassStyle: 'rolling',
    bassWave: 'sawtooth',
    arpWave: 'square',
    leadWave: 'sawtooth',
    chords: [
      { bass: 36, notes: [48, 51, 55, 60] }, // Cm
      { bass: 44, notes: [51, 56, 60, 63] }, // Ab
      { bass: 39, notes: [51, 55, 58, 63] }, // Eb
      { bass: 46, notes: [50, 53, 58, 62] }, // Bb
    ],
    lead: [
      72, null, null, 75, null, null, 79, null, 77, null, 75, null, 74, null, null, null,
      72, null, null, 75, null, null, 80, null, 79, null, 77, null, 75, null, null, null,
      84, null, null, 82, null, null, 80, null, 79, null, 80, null, 82, null, null, null,
      79, null, 77, null, 75, null, 74, null, 72, null, null, null, null, null, null, null,
    ],
    arpOrder: [0, 2, 3, 2, 1, 2, 3, 2],
  },
  glitchCore: {
    id: 'glitchCore',
    name: 'GLITCH CORE',
    desc: 'Industrial stabs and stutters for when the Drift breaks',
    bpm: 134,
    drums: 'four',
    stutter: true,
    bassStyle: 'rolling',
    bassWave: 'square',
    arpWave: 'square',
    arpRate: 1,
    leadWave: 'square',
    chords: [
      { bass: 41, notes: [53, 56, 60, 65] }, // Fm
      { bass: 42, notes: [54, 58, 61, 66] }, // Gb
      { bass: 39, notes: [51, 54, 58, 63] }, // Ebm
      { bass: 37, notes: [49, 53, 56, 61] }, // Db
    ],
    lead: [
      77, 77, null, null, 80, null, 77, null, 75, null, null, 73, null, null, 72, null,
      77, 77, null, null, 82, null, 80, null, 77, null, null, null, 75, 75, null, null,
      89, null, 87, null, 85, null, 84, null, 82, null, 80, null, 77, null, 80, null,
      82, 82, null, 80, null, 77, null, 75, null, 73, null, 72, null, null, null, null,
    ],
    arpOrder: [0, 1, 0, 2, 0, 3, 0, 1],
  },
};

// Love theme (owner request 2026-11-28): attached to SOUNDTRACKS below.
SOUNDTRACKS.neonHearts = {
  id: 'neonHearts',
  name: 'NEON HEARTS',
  desc: 'The love theme: heartbeat kicks, warm sub, lush chords and a sweet melody for two',
  bpm: 118,
  drums: 'heart',
  bassStyle: 'sub',
  bassWave: 'sine',
  arpWave: 'triangle',
  leadWave: 'triangle',
  chords: [
    { bass: 38, notes: [54, 57, 61, 62] }, // Dmaj7
    { bass: 42, notes: [54, 57, 61, 64] }, // F#m7
    { bass: 47, notes: [54, 57, 59, 62] }, // Bm7
    { bass: 43, notes: [55, 59, 62, 66] }, // Gmaj7
  ],
  lead: [
    78, null, null, 76, null, 74, null, null, 76, null, 78, null, 81, null, null, null,
    81, null, null, 78, null, 76, null, null, 78, null, null, null, 73, null, null, null,
    74, null, null, 76, null, 78, null, 81, null, 83, null, 81, 78, null, null, null,
    79, null, 78, null, 76, null, 74, null, 76, null, null, 74, null, null, null, null,
  ],
  arpOrder: [0, 2, 3, 2, 1, 2, 3, 2],
};

// AUTO follows the sector you are in (switches on a bar line). Sector id -> track id.
export const SECTOR_TRACKS = {
  neon: 'neonRush',
  market: 'rainlight',
  snow: 'solarEuphoria',
  desert: 'rustRunner',
  ocean: 'solarEuphoria',
  sakura: 'sakuraDrift',
  canyon: 'rustRunner',
  jungle: 'neonRush',
  lava: 'hyperdrift',
  storm: 'stormBreaker',
  mirror: 'neonHearts',
  prism: 'hyperdrift',
  inverted: 'neonRush',
  kaleido: 'glitchCore',
  glitch: 'glitchCore',
  void: 'stormBreaker',
  underdrift: 'stormBreaker',
  snowworld: 'solarEuphoria',
};

export class SynthAudio {
  constructor({ muted = false, musicEnabled = true, sfxEnabled = true, soundtrack = 'neonRush' } = {}) {
    this.ctx = null;
    this.compressor = null;
    this.masterGain = null;
    this.musicFilter = null;
    this.musicGain = null;
    // Shared persistent synth buses (prevents per-note BiquadFilterNode allocation churn!)
    this.bassBus = null;
    this.chordBus = null;
    this.leadBus = null;
    this.hatBus = null;
    this.snareBus = null;
    this.delayNode = null;
    this.delayFeedback = null;
    this.delayWet = null;
    this.sfxGain = null;
    this.noiseBuffer = null;

    this.muted = Boolean(muted);
    this.musicEnabled = Boolean(musicEnabled);
    this.sfxEnabled = Boolean(sfxEnabled);
    this.soundtrackId = SOUNDTRACKS[soundtrack] ? soundtrack : 'neonRush';

    this._musicRunning = false;
    this._mode = 'off';
    this._stepIndex = 0;
    this._nextStepTime = 0;
    this._timerId = null;

    this._speedKmh = 130;
    this._hyper = false;
    this._boost = false;
    this._chrono = false;
    this._comboMult = 1;

    // Track last AudioParam targets to prevent 60Hz automation queue leaks!
    this._lastCutoff = -1;
    this._lastDelayTime = -1;
    this._lastSfxAt = 0;
  }

  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.14;
      this.compressor.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.62;
      this.masterGain.connect(this.compressor);

      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 4800;
      this.musicFilter.Q.value = 0.7;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.52 : 0;
      this.musicFilter.connect(this.musicGain);
      this.musicGain.connect(this.masterGain);

      // Persistent shared per-instrument tone filters (0 per-note filter allocations!)
      this.bassBus = this.ctx.createBiquadFilter();
      this.bassBus.type = 'lowpass';
      this.bassBus.frequency.value = 680;
      this.bassBus.Q.value = 2.4;
      this.bassBus.connect(this.musicFilter);

      this.chordBus = this.ctx.createBiquadFilter();
      this.chordBus.type = 'lowpass';
      this.chordBus.frequency.value = 2200;
      this.chordBus.connect(this.musicFilter);

      this.leadBus = this.ctx.createBiquadFilter();
      this.leadBus.type = 'lowpass';
      this.leadBus.frequency.value = 3800;
      this.leadBus.connect(this.musicFilter);

      this.hatBus = this.ctx.createBiquadFilter();
      this.hatBus.type = 'highpass';
      this.hatBus.frequency.value = 6800;
      this.hatBus.connect(this.musicFilter);

      this.snareBus = this.ctx.createBiquadFilter();
      this.snareBus.type = 'bandpass';
      this.snareBus.frequency.value = 1850;
      this.snareBus.connect(this.musicFilter);

      // Shared dotted-8th echo delay bus
      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.value = 0.22;
      this.delayFeedback = this.ctx.createGain();
      this.delayFeedback.gain.value = 0.3;
      const delayTone = this.ctx.createBiquadFilter();
      delayTone.type = 'lowpass';
      delayTone.frequency.value = 2400;
      this.delayWet = this.ctx.createGain();
      this.delayWet.gain.value = 0.28;

      this.delayNode.connect(delayTone);
      delayTone.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNode);
      delayTone.connect(this.delayWet);
      this.delayWet.connect(this.musicFilter);
      this.leadBus.connect(this.delayNode);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? 0.72 : 0;
      this.sfxGain.connect(this.masterGain);

      this._createNoiseBuffer();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  /** Stop the audio thread while the app is in the background (AUDIT M7). */
  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  resumeContext() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  _createNoiseBuffer() {
    if (!this.ctx) return;
    const length = Math.floor(this.ctx.sampleRate * 0.45);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  setSoundtrack(trackId) {
    this.autoTrack = trackId === 'auto';
    if (SOUNDTRACKS[trackId]) this.soundtrackId = trackId;
    else if (this.autoTrack && !SOUNDTRACKS[this.soundtrackId]) this.soundtrackId = 'neonRush';
  }

  /** AUTO soundtrack: the sector picks the track; the change lands on the next bar line. */
  setSector(sectorId) {
    if (!this.autoTrack) return;
    const next = SECTOR_TRACKS[sectorId];
    if (next && next !== this.soundtrackId) this._pendingTrack = next;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this._syncGains();
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = Boolean(enabled);
    this._syncGains();
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = Boolean(enabled);
    this._syncGains();
  }

  _syncGains() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.masterGain) this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.62, t, 0.025);
    if (this.musicGain) this.musicGain.gain.setTargetAtTime(this.musicEnabled ? 0.52 : 0, t, 0.04);
    if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? 0.72 : 0, t, 0.025);
  }

  setMusicState({
    active,
    mode = 'play',
    speedKmh = 130,
    hyper = false,
    boost = false,
    chrono = false,
    comboMult = 1,
    boss = false,
    beatSec = 0,
  }) {
    this._boss = Boolean(boss);
    this._gameBeatSec = beatSec > 0 ? beatSec : 0;
    this._speedKmh = speedKmh;
    this._hyper = Boolean(hyper);
    this._boost = Boolean(boost);
    this._chrono = Boolean(chrono);
    this._comboMult = comboMult || 1;
    const nextMode = active ? mode : 'off';
    const modeChanged = nextMode !== this._mode;
    this._mode = nextMode;

    // Only write AudioParam when cutoff shifts significantly (eliminates 60Hz param queue leak!)
    if (this.ctx && this.musicFilter) {
      const rushRatio = Math.max(0, Math.min(1, (speedKmh - 130) / 220));
      const targetCutoff = Math.round(
        this._chrono
          ? 980
          : this._mode === 'menu'
          ? 2100
          : 3400 + rushRatio * 4800 + (this._hyper || this._boost ? 1800 : 0)
      );
      if (Math.abs(targetCutoff - this._lastCutoff) >= 80) {
        this._lastCutoff = targetCutoff;
        this.musicFilter.frequency.setTargetAtTime(targetCutoff, this.ctx.currentTime, 0.14);
      }
    }

    if (active && !this._musicRunning) {
      this.unlock();
      if (!this.ctx) return;
      this._musicRunning = true;
      this._stepIndex = 0;
      this._nextStepTime = this.ctx.currentTime + 0.06;
      this._timerId = window.setInterval(() => this._scheduleMusic(), 50);
    } else if (active && modeChanged && this._mode === 'play') {
      this._stepIndex = 0;
    } else if (!active && this._musicRunning) {
      this._musicRunning = false;
      if (this._timerId !== null) {
        window.clearInterval(this._timerId);
        this._timerId = null;
      }
    }
  }

  _currentBpm() {
    const track = SOUNDTRACKS[this.soundtrackId] || SOUNDTRACKS.neonRush;
    if (this._mode === 'menu') return track.bpm * 0.84;
    // Beat-synced world (M6): in a run the music follows the game's decision beat, so it
    // speeds up as the run deepens (one decision per 1.5 beats: 0.72 s = 125 bpm,
    // 0.56 s = 161 bpm). Chrono Slow still slows it.
    if (this._gameBeatSec > 0) return (90 / this._gameBeatSec) * (this._chrono ? 0.78 : 1);
    const rushBonus = Math.max(0, Math.min(14, ((this._speedKmh - 130) / 220) * 14));
    const boostBonus = (this._hyper ? 6 : 0) + (this._boost ? 4 : 0);
    const chronoScale = this._chrono ? 0.78 : 1.0;
    return (track.bpm + rushBonus + boostBonus) * chronoScale;
  }

  _scheduleMusic() {
    if (!this.ctx || !this._musicRunning) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    // Burst guard: if thread stalled (e.g. app resumed), jump cleanly instead of dumping 50 notes!
    if (this._nextStepTime < now - 0.18) {
      this._nextStepTime = now + 0.04;
    }

    const bpm = this._currentBpm();
    const stepDur = 60 / bpm / 4;
    const targetDelay = stepDur * 3;
    if (this.delayNode && Math.abs(targetDelay - this._lastDelayTime) > 0.008) {
      this._lastDelayTime = targetDelay;
      this.delayNode.delayTime.setTargetAtTime(targetDelay, now, 0.1);
    }

    // Schedule 350 ms ahead so a 150 ms main-thread stall never starves the music (Lane D1).
    let scheduled = 0;
    while (this._nextStepTime < now + 0.35 && scheduled < 12) {
      if (this._stepIndex % 4 === 0) {
        const q = this._quarters || (this._quarters = []);
        q.push(this._nextStepTime, stepDur * 4);
        if (q.length > 24) q.splice(0, q.length - 24);
      }
      this._triggerMusicStep(this._stepIndex, this._nextStepTime, stepDur);
      this._nextStepTime += stepDur;
      this._stepIndex = (this._stepIndex + 1) % 128;
      scheduled++;
    }
  }

  _triggerMusicStep(step, t, dur) {
    if (this.muted || !this.musicEnabled || !this.ctx || !this.musicFilter) return;

    if (this._pendingTrack && step % 16 === 0) {
      this.soundtrackId = this._pendingTrack;
      this._pendingTrack = null;
    }
    const track = SOUNDTRACKS[this.soundtrackId] || SOUNDTRACKS.neonRush;
    const bar = Math.floor(step / 16);
    const barStep = step % 16;
    const chord = track.chords[bar % 4];
    const isDrop = bar >= 4 || this._hyper || this._boost || this._boss;
    const isBuildBar = bar === 3;
    const rushRatio = Math.max(0, Math.min(1, (this._speedKmh - 130) / 220));

    if (this._mode === 'menu') {
      if (barStep === 0) {
        this._playChord(chord.notes, t, dur * 14, 0.06, false);
      }
      if (barStep % 4 === 0) {
        const arpNote = chord.notes[track.arpOrder[(barStep / 4) % track.arpOrder.length]] + 12;
        this._playVoice('triangle', midiToHz(arpNote), t, dur * 2.2, 0.055, this.leadBus);
      }
      return;
    }

    // Architect Encounter: a driving low ostinato under the drop (boss variation)
    if (this._boss && barStep % 2 === 0) {
      this._playVoice('sawtooth', midiToHz(chord.notes[0] - 24 + (barStep % 8 === 6 ? 3 : 0)), t, dur * 0.9, 0.075, this.leadBus);
    }

    // 1. Drums: each track has its own groove
    const drums = track.drums || 'four';
    let kick;
    let snare;
    if (drums === 'breaks') {
      kick = barStep === 0 || barStep === 10 || (isDrop && barStep === 7);
      snare = barStep === 4 || barStep === 12;
    } else if (drums === 'heart') {
      // a heartbeat: lub-dub on 1 and 3, the dub a touch softer
      if (barStep === 1 || barStep === 9) this._playKick(t, isDrop ? 0.34 : 0.28);
      kick = barStep === 0 || barStep === 8;
      snare = isDrop && (barStep === 4 || barStep === 12);
    } else if (drums === 'half') {
      kick = barStep === 0 || barStep === 11 || (isDrop && barStep === 6);
      snare = barStep === 8;
    } else {
      kick = barStep % 4 === 0;
      snare = barStep === 4 || barStep === 12;
    }
    kick = kick || (isBuildBar && barStep >= 12 && barStep % 2 === 0) || (this._boss && barStep % 4 === 2);
    if (kick) this._playKick(t, isDrop ? 0.56 : 0.46);

    if (snare) {
      this._playNoise(t, drums === 'shuffle' ? 0.08 : 0.12, isDrop ? 0.28 : 0.22, this.snareBus);
    } else if (drums === 'breaks' && barStep === 14) {
      this._playNoise(t, 0.05, 0.1, this.snareBus); // ghost snare
    } else if (isBuildBar && barStep >= 8 && barStep % 2 === 0) {
      this._playNoise(t, 0.09, 0.14 + (barStep - 8) * 0.02, this.snareBus);
    }

    if (drums === 'shuffle') {
      // swung off-beat hats, the house shuffle
      if (barStep % 4 === 2) this._playNoise(t + dur * 0.18, 0.06, isDrop ? 0.13 : 0.1, this.hatBus);
      else if (barStep % 4 === 3 && (isDrop || rushRatio > 0.2)) this._playNoise(t + dur * 0.12, 0.02, 0.05, this.hatBus);
    } else if (barStep % 4 === 2) {
      this._playNoise(t, 0.07, isDrop ? 0.11 : 0.08, this.hatBus);
    } else if (barStep % 2 === 1 && (isDrop || rushRatio > 0.3 || drums === 'breaks')) {
      this._playNoise(t, 0.025, 0.055, this.hatBus);
    }
    if (track.stutter && isDrop && barStep >= 12 && bar % 2 === 1) {
      this._playNoise(t + dur * 0.5, 0.02, 0.07, this.hatBus); // glitch stutter
    }

    if (step === 64) {
      this._playNoise(t, 0.4, 0.2, this.hatBus);
    }

    // 2. Pumping Supersaw Chords (uses shared chordBus — lean 3-note triad!)
    if (barStep === 0 || (isDrop && barStep === 6) || (isDrop && barStep === 10)) {
      const chordDur = barStep === 0 ? dur * (isDrop ? 5.6 : 12) : dur * 4.0;
      this._playChord(chord.notes, t, chordDur, isDrop ? 0.11 : 0.08, true);
    }

    // 3. Bass (uses shared bassBus): octave pump, rolling 16ths or a long sub
    const bassWave = track.bassWave || 'sawtooth';
    const bassStyle = track.bassStyle || 'octave';
    if (bassStyle === 'sub') {
      if (barStep === 0 || barStep === 8 || (isDrop && barStep === 14)) this._playVoice(bassWave, midiToHz(chord.bass), t, dur * 7, isDrop ? 0.34 : 0.28, this.bassBus);
    } else if (bassStyle === 'rolling') {
      const fifth = barStep % 4 === 3 ? 7 : 0;
      this._playVoice(bassWave, midiToHz(chord.bass + fifth + (barStep % 8 === 6 ? 12 : 0)), t, dur * 0.9, isDrop ? 0.22 : 0.17, this.bassBus);
    } else if (barStep % 2 === 0) {
      const isOffbeatOctave = barStep % 4 === 2;
      const bassMidi = chord.bass + (isOffbeatOctave ? 12 : 0);
      this._playVoice(bassWave, midiToHz(bassMidi), t, dur * 1.8, isDrop ? 0.28 : 0.23, this.bassBus);
    }

    // 4. Arp (uses shared leadBus -> echo delay); some tracks run it in 16ths
    const arpRate = track.arpRate || 2;
    if (barStep % arpRate === 0) {
      const arpIdx = track.arpOrder[(barStep / arpRate) % track.arpOrder.length | 0];
      const octaveLift = this._hyper || this._comboMult >= 4 ? 24 : 12;
      const arpMidi = chord.notes[arpIdx % chord.notes.length] + octaveLift;
      this._playVoice(track.arpWave || 'triangle', midiToHz(arpMidi), t, dur * (arpRate === 1 ? 0.8 : 1.4), arpRate === 1 ? 0.06 : 0.08, this.leadBus);
    }

    // 5. Soaring Heroic Lead Melody
    if (bar >= 2 || this._hyper || rushRatio > 0.45) {
      const leadMidi = track.lead[step % 64];
      if (leadMidi !== null && leadMidi !== undefined) {
        const freq = midiToHz(leadMidi + (this._hyper ? 12 : 0));
        this._playVoice(track.leadWave || 'sawtooth', freq, t, dur * (track.leadPluck ? 1.1 : 2.2), isDrop ? 0.12 : 0.095, this.leadBus, 6);
      }
    }
  }

  _playVoice(type, freq, t, dur, volume, dest, detune = 0) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (detune) osc.detune.setValueAtTime(detune, t);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(t);
    osc.stop(t + dur + 0.015);
  }

  _playKick(t, volume) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain);
    gain.connect(this.musicFilter);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(t);
    osc.stop(t + 0.19);
  }

  _playChord(midiNotes, t, dur, volume, sidechain) {
    const gain = this.ctx.createGain();
    if (sidechain) {
      gain.gain.setValueAtTime(0.008, t);
      gain.gain.linearRampToValueAtTime(volume, t + 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    } else {
      gain.gain.setValueAtTime(0.005, t);
      gain.gain.linearRampToValueAtTime(volume, t + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    }
    gain.connect(this.chordBus);

    // Lean 3-voice warm saw chord (instead of 8 oscillators + filter per hit!)
    const voices = midiNotes.slice(0, 3);
    let remaining = voices.length;
    for (let i = 0; i < voices.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(midiToHz(voices[i]), t);
      osc.detune.setValueAtTime((i - 1) * 7, t);
      osc.connect(gain);
      osc.onended = () => {
        osc.disconnect();
        remaining--;
        if (remaining === 0) gain.disconnect();
      };
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }
  }

  _playNoise(t, duration, volume, dest) {
    if (!this.noiseBuffer || !this.ctx) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(gain);
    gain.connect(dest);
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
    };
    src.start(t);
    src.stop(t + duration + 0.015);
  }

  _tone({ type = 'sine', freqStart, freqEnd, duration = 0.14, volume = 0.25, delay = 0 }) {
    if (this.muted || !this.sfxEnabled || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
    }
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(t);
    osc.stop(t + duration + 0.015);
  }

  playUiTap() {
    this.unlock();
    this._tone({ type: 'triangle', freqStart: 560, freqEnd: 780, duration: 0.055, volume: 0.13 });
  }

  playUnlockChime() {
    this.unlock();
    this._tone({ type: 'triangle', freqStart: 523, freqEnd: 523, duration: 0.08, volume: 0.2 });
    this._tone({ type: 'triangle', freqStart: 659, freqEnd: 659, duration: 0.08, volume: 0.2, delay: 0.06 });
    this._tone({ type: 'triangle', freqStart: 784, freqEnd: 1046, duration: 0.2, volume: 0.22, delay: 0.12 });
  }

  /**
   * Where the music is right now: phase within the current beat (0 = on the kick) and the
   * beat length. The renderer pulses the world on it (beat-synced world, M6).
   */
  beatInfo() {
    if (!this.ctx || !this._musicRunning || !this._quarters || this.ctx.state !== 'running') return null;
    const now = this.ctx.currentTime;
    const q = this._quarters;
    for (let i = q.length - 2; i >= 0; i -= 2) {
      if (q[i] <= now) return { phase: Math.min(1, (now - q[i]) / q[i + 1]), beat: q[i + 1] };
    }
    return null;
  }

  /** Briefly ducks the music under a big sound so nothing clips (Lane D3). */
  _duck(depth = 0.45, hold = 0.22) {
    if (!this.musicGain || !this.musicEnabled) return;
    const t = this.ctx.currentTime;
    const g = this.musicGain.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0.52 * depth, t, 0.015);
    g.setTargetAtTime(0.52, t + hold, 0.18);
  }

  handleEvents(events) {
    if (!events || events.length === 0) return;
    if (this.muted || !this.sfxEnabled || !this.ctx) return;

    const now = this.ctx.currentTime;
    for (const ev of events) {
      if (ev.type === 'crash' || ev.type === 'hullDamage' || ev.type === 'encounterStart' || ev.type === 'handSlam') {
        this._duck(ev.type === 'crash' ? 0.25 : 0.5, ev.type === 'crash' ? 0.6 : 0.22);
        break;
      }
    }
    // Cap SFX bursts per tick so multi-shard magnet pickups never spam 15 overlapping nodes
    let count = 0;

    for (const ev of events) {
      if (count >= 3) break;
      switch (ev.type) {
        case 'laneShift':
          if (ev.gear === 'snowboard') {
            // a carve: a hiss of snow off the edge
            this._playNoise(now, 0.18, 0.16, this.sfxGain);
            count++;
            break;
          }
          this._tone({
            type: 'triangle',
            freqStart: ev.delta > 0 ? 310 : 370,
            freqEnd: ev.delta > 0 ? 480 : 260,
            duration: 0.07,
            volume: 0.14,
          });
          count++;
          break;
        case 'jump':
          this._tone({ type: 'sine', freqStart: 260, freqEnd: 680, duration: 0.13, volume: 0.22 });
          count++;
          break;
        case 'slam':
          this._tone({ type: 'sawtooth', freqStart: 420, freqEnd: 95, duration: 0.11, volume: 0.18 });
          count++;
          break;
        case 'slamLand':
          this._tone({ type: 'sine', freqStart: 130, freqEnd: 38, duration: 0.16, volume: 0.32 });
          count++;
          break;
        case 'duck':
          this._tone({ type: 'triangle', freqStart: 320, freqEnd: 150, duration: 0.08, volume: 0.15 });
          count++;
          break;
        case 'phaseShift': {
          const base = ev.phase === 'cyan' ? 540 : 410;
          this._tone({ type: 'sine', freqStart: base, freqEnd: base * 1.5, duration: 0.1, volume: 0.2 });
          count++;
          break;
        }
        case 'shard': {
          if (now - this._lastSfxAt < 0.045) break;
          this._lastSfxAt = now;
          const idx = Math.min(PENTATONIC_SEMITONES.length - 1, (ev.combo || 1) % PENTATONIC_SEMITONES.length);
          const freq = 783.99 * Math.pow(2, PENTATONIC_SEMITONES[idx] / 12);
          // a minted coin: a bright strike, then a ringing fifth with a faint metallic partial
          this._tone({ type: 'triangle', freqStart: freq, freqEnd: freq, duration: 0.05, volume: 0.12 });
          this._tone({ type: 'sine', freqStart: freq * 1.5, freqEnd: freq * 1.5, duration: 0.16, volume: 0.1, delay: 0.04 });
          this._tone({ type: 'sine', freqStart: freq * 2.76, freqEnd: freq * 2.74, duration: 0.1, volume: 0.03, delay: 0.04 });
          count++;
          break;
        }
        // ---- real worlds (M9)
        case 'worldEnter':
          this._playNoise(now, 0.5, 0.2, this.sfxGain);
          this._tone({ type: 'sine', freqStart: 523.25, freqEnd: 523.25, duration: 0.25, volume: 0.12 });
          this._tone({ type: 'sine', freqStart: 783.99, freqEnd: 783.99, duration: 0.35, volume: 0.12, delay: 0.1 });
          this._tone({ type: 'sine', freqStart: 1046.5, freqEnd: 1046.5, duration: 0.5, volume: 0.1, delay: 0.2 });
          count++;
          break;
        // ---- gravity chambers (M9)
        case 'gravityWarn':
          this._tone({ type: 'square', freqStart: 880, freqEnd: 880, duration: 0.12, volume: 0.1 });
          this._tone({ type: 'square', freqStart: 660, freqEnd: 660, duration: 0.12, volume: 0.1, delay: 0.16 });
          this._tone({ type: 'square', freqStart: 880, freqEnd: 880, duration: 0.12, volume: 0.1, delay: 0.32 });
          count++;
          break;
        case 'gravityFlip':
          this._tone({ type: 'sine', freqStart: ev.on ? 180 : 720, freqEnd: ev.on ? 720 : 180, duration: 0.55, volume: 0.2 });
          this._playNoise(now, 0.4, 0.12, this.sfxGain);
          count++;
          break;
        // ---- the Underdrift (M9)
        case 'hellAttack': {
          const ranged = ev.kind === 'ranged';
          if (ranged) {
            this._tone({ type: 'square', freqStart: ev.heavy ? 260 : 900, freqEnd: ev.heavy ? 60 : 180, duration: ev.heavy ? 0.22 : 0.09, volume: 0.13 });
            this._playNoise(now, ev.heavy ? 0.18 : 0.06, 0.18, this.sfxGain);
          } else {
            this._playNoise(now, ev.heavy ? 0.16 : 0.08, ev.hits ? 0.12 : 0.07, this.sfxGain);
            this._tone({ type: 'sine', freqStart: ev.heavy ? 420 : 700, freqEnd: ev.heavy ? 120 : 260, duration: 0.09, volume: 0.09 });
          }
          count++;
          break;
        }
        case 'demonHit':
          this._tone({ type: 'triangle', freqStart: ev.heavy ? 150 : 210, freqEnd: 70, duration: 0.12, volume: 0.22 });
          count++;
          break;
        case 'demonDown':
          this._tone({ type: 'sawtooth', freqStart: 240, freqEnd: 40, duration: 0.45, volume: 0.18 });
          this._playNoise(now, 0.35, 0.2, this.sfxGain);
          count++;
          break;
        case 'demonWindup':
          this._tone({ type: 'sawtooth', freqStart: 70, freqEnd: 140, duration: 0.5, volume: 0.12 });
          count++;
          break;
        case 'hellBlock':
          this._tone({ type: 'square', freqStart: 1200, freqEnd: 900, duration: 0.07, volume: 0.12 });
          this._tone({ type: 'sine', freqStart: 2400, freqEnd: 2350, duration: 0.18, volume: 0.05, delay: 0.02 });
          count++;
          break;
        case 'hellHurt':
          this._tone({ type: 'sawtooth', freqStart: 180, freqEnd: 60, duration: 0.25, volume: 0.24 });
          this._playNoise(now, 0.2, 0.25, this.sfxGain);
          count++;
          break;
        case 'underworldFall':
          this._tone({ type: 'sawtooth', freqStart: 420, freqEnd: 50, duration: 1.8, volume: 0.16 });
          this._playNoise(now, 1.6, 0.14, this.sfxGain);
          count++;
          break;
        case 'underworldArena':
        case 'slabDrop':
          this._tone({ type: 'sine', freqStart: 90, freqEnd: 32, duration: 0.6, volume: 0.32 });
          this._playNoise(now, 0.4, 0.26, this.sfxGain);
          count++;
          break;
        case 'roadCrack':
          this._playNoise(now, 0.5, 0.12, this.sfxGain);
          this._tone({ type: 'sine', freqStart: 55, freqEnd: 45, duration: 0.6, volume: 0.18 });
          count++;
          break;
        case 'underworldWin':
        case 'underworldExit':
          this._tone({ type: 'triangle', freqStart: 392, freqEnd: 392, duration: 0.18, volume: 0.16 });
          this._tone({ type: 'triangle', freqStart: 523.25, freqEnd: 523.25, duration: 0.18, volume: 0.16, delay: 0.12 });
          this._tone({ type: 'triangle', freqStart: 783.99, freqEnd: 783.99, duration: 0.4, volume: 0.18, delay: 0.24 });
          count++;
          break;
        case 'crystal':
          this._tone({ type: 'sine', freqStart: 330, freqEnd: 990, duration: 0.25, volume: 0.16 });
          this._tone({ type: 'triangle', freqStart: 660, freqEnd: 660, duration: 0.3, volume: 0.08, delay: 0.08 });
          count++;
          break;
        case 'fuelCell':
          this._tone({ type: 'sine', freqStart: 660, freqEnd: 1320, duration: 0.16, volume: 0.16 });
          count++;
          break;
        case 'boostPad':
          this._tone({ type: 'sawtooth', freqStart: 300, freqEnd: 980, duration: 0.22, volume: 0.2 });
          count++;
          break;
        case 'phaseShatter':
          this._tone({ type: 'sawtooth', freqStart: 440, freqEnd: 880, duration: 0.15, volume: 0.2 });
          this._playNoise(now, 0.12, 0.22, this.sfxGain);
          count++;
          break;
        case 'closeCall':
          this._tone({ type: 'sine', freqStart: 780, freqEnd: 1220, duration: 0.11, volume: 0.17 });
          count++;
          break;
        case 'powerup':
          this._tone({ type: 'triangle', freqStart: 523, freqEnd: 880, duration: 0.18, volume: 0.22 });
          count++;
          break;
        case 'shieldBreak':
          this._tone({ type: 'sawtooth', freqStart: 600, freqEnd: 120, duration: 0.24, volume: 0.28 });
          count++;
          break;
        case 'zenBounce':
          this._tone({ type: 'sine', freqStart: 420, freqEnd: 260, duration: 0.16, volume: 0.2 });
          count++;
          break;
        case 'hyperStart':
          this._tone({ type: 'sawtooth', freqStart: 220, freqEnd: 880, duration: 0.36, volume: 0.24 });
          this._playNoise(now, 0.3, 0.2, this.sfxGain);
          count++;
          break;
        case 'surgeBlast':
          this._tone({ type: 'square', freqStart: 310, freqEnd: 620, duration: 0.09, volume: 0.15 });
          count++;
          break;
        case 'sectorChange':
          this._tone({ type: 'triangle', freqStart: 330, freqEnd: 660, duration: 0.3, volume: 0.2 });
          count++;
          break;
        case 'countdownTick':
          this._tone({ type: 'sine', freqStart: 660, freqEnd: 660, duration: 0.08, volume: 0.16 });
          count++;
          break;
        case 'hullDamage':
          this._tone({ type: 'sawtooth', freqStart: 240, freqEnd: 90, duration: 0.22, volume: 0.28 });
          count++;
          break;
        case 'phantomHandAppear':
          this._tone({ type: 'sine', freqStart: 140, freqEnd: 420, duration: 0.4, volume: 0.22 });
          count++;
          break;
        case 'rearrangeTelegraph':
          this._tone({ type: 'triangle', freqStart: 420, freqEnd: 620, duration: 0.1, volume: 0.14 });
          count++;
          break;
        case 'storyTransmission':
          this._tone({ type: 'sine', freqStart: 880, freqEnd: 1120, duration: 0.09, volume: 0.14 });
          count++;
          break;
        // ---- Living Drift (M5) tells: every mover is heard before it matters
        case 'trainHorn':
          // two-tone horn from far away
          this._tone({ type: 'sawtooth', freqStart: 233, freqEnd: 228, duration: 0.42, volume: 0.13 });
          this._tone({ type: 'sawtooth', freqStart: 294, freqEnd: 288, duration: 0.42, volume: 0.1 });
          count++;
          break;
        case 'carSignal':
          // indicator: three soft clicks
          for (let k = 0; k < 3; k++) this._tone({ type: 'square', freqStart: 1400, freqEnd: 1100, duration: 0.025, volume: 0.07, delay: k * 0.167 });
          count++;
          break;
        case 'popupRise':
          this._tone({ type: 'sine', freqStart: 70, freqEnd: 140, duration: 0.3, volume: 0.2 });
          count++;
          break;
        case 'glitchTell':
          // the signature crackle every trap makes before it fires
          this._playNoise(now, 0.07, 0.16, this.sfxGain);
          this._tone({ type: 'square', freqStart: 1900, freqEnd: 240, duration: 0.09, volume: 0.09 });
          this._tone({ type: 'square', freqStart: 2400, freqEnd: 300, duration: 0.07, volume: 0.07, delay: 0.09 });
          count++;
          break;
        case 'gateFlip':
          this._tone({ type: 'sawtooth', freqStart: 700, freqEnd: 350, duration: 0.12, volume: 0.15 });
          this._playNoise(now, 0.08, 0.15, this.sfxGain);
          count++;
          break;
        case 'trapDiscovered':
          this._tone({ type: 'triangle', freqStart: 392, freqEnd: 392, duration: 0.12, volume: 0.16 });
          this._tone({ type: 'triangle', freqStart: 311, freqEnd: 311, duration: 0.2, volume: 0.16, delay: 0.13 });
          count++;
          break;
        case 'brakePad':
          this._tone({ type: 'sawtooth', freqStart: 520, freqEnd: 110, duration: 0.3, volume: 0.2 });
          count++;
          break;
        case 'crumbleDrop':
        case 'ceilingDrop':
          this._tone({ type: 'sine', freqStart: 160, freqEnd: 50, duration: 0.25, volume: 0.24 });
          this._playNoise(now, 0.15, 0.18, this.sfxGain);
          count++;
          break;
        case 'runawayShards':
          this._tone({ type: 'triangle', freqStart: 1200, freqEnd: 600, duration: 0.12, volume: 0.12 });
          count++;
          break;
        case 'handSlam':
          this._tone({ type: 'sine', freqStart: 90, freqEnd: 30, duration: 0.35, volume: 0.34 });
          this._playNoise(now, 0.2, 0.25, this.sfxGain);
          count++;
          break;
        case 'handFlick':
          this._tone({ type: 'triangle', freqStart: 900, freqEnd: 1800, duration: 0.08, volume: 0.14 });
          count++;
          break;
        case 'encounterStart':
          this._tone({ type: 'sawtooth', freqStart: 55, freqEnd: 220, duration: 1.2, volume: 0.22 });
          count++;
          break;
        case 'encounterSurvived':
          this._tone({ type: 'triangle', freqStart: 523, freqEnd: 1046, duration: 0.5, volume: 0.24 });
          this._tone({ type: 'triangle', freqStart: 659, freqEnd: 1318, duration: 0.5, volume: 0.18, delay: 0.08 });
          count++;
          break;
        case 'stomp':
          this._tone({ type: 'square', freqStart: 160, freqEnd: 60, duration: 0.18, volume: 0.26 });
          this._playNoise(now, 0.12, 0.2, this.sfxGain);
          count++;
          break;
        case 'token':
          this._tone({ type: 'triangle', freqStart: 988, freqEnd: 1318, duration: 0.12, volume: 0.16 });
          this._tone({ type: 'triangle', freqStart: 1318, freqEnd: 1760, duration: 0.14, volume: 0.12, delay: 0.07 });
          count++;
          break;
        case 'stompPull':
          this._tone({ type: 'sine', freqStart: 700, freqEnd: 1400, duration: 0.14, volume: 0.14 });
          count++;
          break;
        case 'crash':
          this._tone({ type: 'sawtooth', freqStart: 180, freqEnd: 32, duration: 0.5, volume: 0.36 });
          this._playNoise(now, 0.3, 0.3, this.sfxGain);
          count++;
          break;
        default:
          break;
      }
    }
  }
}
