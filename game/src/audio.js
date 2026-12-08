// audio.js — every sound is synthesised with WebAudio: no audio files,
// no network. Whistle (start / goal / full time), kick thump, crowd cheer
// (filtered noise swell) and UI clicks. Safe to call before any gesture:
// the context is created lazily and every method no-ops when muted or
// when the browser has no AudioContext (headless screenshots).

export function createAudio() {
  let ctx = null;
  let muted = false;
  let cheerNodes = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  // Short filtered-noise burst, the boot hitting the ball.
  function kick(power = 0.6) {
    const c = ensure();
    if (!c || muted) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.09);
    gain.gain.setValueAtTime(0.35 * power + 0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  // A referee whistle: a bright square wave with vibrato, blown in blasts.
  function whistle(blasts = 1, blastSec = 0.28) {
    const c = ensure();
    if (!c || muted) return;
    for (let i = 0; i < blasts; i++) {
      const t = c.currentTime + i * (blastSec + 0.12);
      const osc = c.createOscillator();
      const lfo = c.createOscillator();
      const lfoGain = c.createGain();
      const gain = c.createGain();
      osc.type = 'square';
      osc.frequency.value = 2350;
      lfo.type = 'sine';
      lfo.frequency.value = 28;
      lfoGain.gain.value = 90;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.03);
      gain.gain.setValueAtTime(0.11, t + blastSec - 0.05);
      gain.gain.linearRampToValueAtTime(0.0001, t + blastSec);
      lfo.connect(lfoGain).connect(osc.frequency);
      osc.connect(gain).connect(c.destination);
      osc.start(t);
      osc.stop(t + blastSec + 0.02);
      lfo.start(t);
      lfo.stop(t + blastSec + 0.02);
    }
  }

  // Crowd cheer: white noise through a band-pass, swelling then fading.
  function cheer(seconds = 1.6, level = 0.5) {
    const c = ensure();
    if (!c || muted) return;
    stopCheer();
    const t = c.currentTime;
    const len = Math.floor(c.sampleRate * seconds);
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.16 * level, t + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    src.connect(filter).connect(gain).connect(c.destination);
    src.start(t);
    cheerNodes = { src, gain };
  }

  function stopCheer() {
    if (!cheerNodes) return;
    try { cheerNodes.src.stop(); } catch { /* already stopped */ }
    cheerNodes = null;
  }

  function click() {
    const c = ensure();
    if (!c || muted) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 660;
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  return {
    kick, whistle, cheer, click,
    toggleMute() { muted = !muted; if (muted) stopCheer(); return muted; },
    get muted() { return muted; },
    unlock() { ensure(); },
  };
}
