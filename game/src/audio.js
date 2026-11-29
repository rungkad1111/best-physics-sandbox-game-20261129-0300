// Procedural sound: every effect is a few WebAudio oscillators and noise
// bursts, built at play time. No audio files, no network, nothing to load.
// In a headless run (or a browser with sound off) every call is a no-op.

const SOUNDS = {
  click: { freq: 660, dur: 0.06, type: 'square', gain: 0.08 },
  build: { freq: 220, dur: 0.09, type: 'triangle', gain: 0.12 },
  snap: { freq: 140, dur: 0.16, type: 'sawtooth', gain: 0.16 },
  thud: { freq: 70, dur: 0.14, type: 'sine', gain: 0.2 },
  boom: { freq: 50, dur: 0.5, type: 'sine', gain: 0.3 },
  win: { freq: 523, dur: 0.4, type: 'triangle', gain: 0.14 },
  star: { freq: 880, dur: 0.18, type: 'sine', gain: 0.12 },
};

export function createAudio() {
  let ctx = null;
  let enabled = true;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }

  function tone(freq, dur, type, gain, when = 0) {
    const ac = ensure();
    if (!ac || !enabled) return;
    try {
      const osc = ac.createOscillator();
      const amp = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ac.currentTime + when);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * 0.5), ac.currentTime + when + dur);
      amp.gain.setValueAtTime(gain, ac.currentTime + when);
      amp.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + when + dur);
      osc.connect(amp);
      amp.connect(ac.destination);
      osc.start(ac.currentTime + when);
      osc.stop(ac.currentTime + when + dur + 0.02);
    } catch {
      // Sound is garnish: a failure here must never break the game.
    }
  }

  return {
    play(name) {
      const s = SOUNDS[name];
      if (!s) return;
      if (name === 'win') {
        tone(523, 0.16, 'triangle', 0.14, 0);
        tone(659, 0.16, 'triangle', 0.14, 0.12);
        tone(784, 0.3, 'triangle', 0.14, 0.24);
        return;
      }
      if (name === 'boom') {
        tone(50, 0.5, 'sine', 0.3, 0);
        tone(35, 0.4, 'sawtooth', 0.12, 0.02);
        return;
      }
      tone(s.freq, s.dur, s.type, s.gain);
    },
    setEnabled(value) {
      enabled = value;
    },
    resume() {
      const ac = ensure();
      if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
    },
  };
}
