// audio.js — every sound is synthesized with WebAudio. No audio files.
// One job: thrust hum, scan ping, discovery chime, alarm, clicks. Mute with U.

export function createAudio() {
  return {
    ctx: null,
    master: null,
    thrustOsc: null,
    thrustGain: null,
    muted: false,
    enabled: false,
  };
}

export function ensureAudio(audio) {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
    return;
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio.ctx = new Ctx();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = 0.35;
    audio.master.connect(audio.ctx.destination);
    audio.enabled = true;
  } catch (_e) {
    audio.enabled = false;
  }
}

function tone(audio, freq, dur, type, vol, slideTo) {
  if (!audio.enabled || audio.muted || !audio.ctx) return;
  const t0 = audio.ctx.currentTime;
  const osc = audio.ctx.createOscillator();
  const gain = audio.ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(vol || 0.2, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function playClick(audio) { tone(audio, 660, 0.06, 'square', 0.08); }
export function playPing(audio) { tone(audio, 1180, 0.18, 'sine', 0.14, 1560); }
export function playChime(audio) {
  tone(audio, 523, 0.35, 'sine', 0.18);
  setTimeout(() => tone(audio, 784, 0.4, 'sine', 0.16), 110);
  setTimeout(() => tone(audio, 1046, 0.5, 'sine', 0.14), 230);
}
export function playAlarm(audio) { tone(audio, 220, 0.3, 'sawtooth', 0.12, 160); }
export function playThud(audio) { tone(audio, 90, 0.2, 'triangle', 0.25, 55); }

export function setThrustHum(audio, on) {
  if (!audio.enabled || !audio.ctx) return;
  if (on && !audio.thrustOsc) {
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 52;
    gain.gain.value = audio.muted ? 0 : 0.05;
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start();
    audio.thrustOsc = osc;
    audio.thrustGain = gain;
  } else if (!on && audio.thrustOsc) {
    try { audio.thrustOsc.stop(); } catch (_e) {}
    audio.thrustOsc.disconnect();
    audio.thrustGain.disconnect();
    audio.thrustOsc = null;
    audio.thrustGain = null;
  }
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.master) audio.master.gain.value = muted ? 0 : 0.35;
  if (audio.thrustGain) audio.thrustGain.gain.value = muted ? 0 : 0.05;
}
