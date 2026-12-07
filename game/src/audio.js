// Kickoff Riot — synthesized audio. Everything is generated with WebAudio
// oscillators and one shared noise buffer; no asset files, no network. The
// context unlocks on the first user gesture (browsers refuse audio before
// that), and every entry point is a no-op if the context is missing or muted.
const KR_AUDIO = (function () {
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let crowdGain = null;
  let crowdOn = false;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 6;
      comp.connect(ctx.destination);
      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(comp);
      // 2 s of white noise, reused for kicks, crowd, whistle breath.
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return true;
    } catch (e) {
      ctx = null;
      return false;
    }
  }

  function unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(function () {});
  }

  function tone(freq, dur, type, gain, slideTo, delay) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.2, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  function noise(dur, gain, filterFreq, q, delay) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + (delay || 0);
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = filterFreq || 800;
    f.Q.value = q || 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain || 0.15, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f);
    f.connect(g);
    g.connect(master);
    s.start(t0);
    s.stop(t0 + dur + 0.05);
  }

  const api = {
    unlock: unlock,
    isMuted: function () { return muted; },
    toggleMute: function () { muted = !muted; if (muted) api.crowd(false); return muted; },

    // Ball struck: power 0..1. Thump + leather slap.
    kick: function (power) {
      const p = Math.max(0, Math.min(1, power || 0.5));
      tone(120 + 60 * p, 0.09, 'triangle', 0.28 + 0.2 * p, 60);
      noise(0.05, 0.1 + 0.12 * p, 1800, 0.8);
    },
    shot: function () {
      tone(140, 0.14, 'triangle', 0.42, 50);
      noise(0.12, 0.24, 2400, 0.7);
      tone(760, 0.1, 'sine', 0.1, 1400, 0.01); // whoosh on top
    },
    pass: function () {
      tone(150, 0.07, 'triangle', 0.2, 80);
      noise(0.04, 0.09, 1500, 0.9);
    },
    bounce: function (v) {
      noise(0.045, 0.06 + 0.1 * (v || 0.5), 900, 1.2);
      tone(90, 0.05, 'sine', 0.08 + 0.08 * (v || 0.5), 55);
    },
    post: function () {
      tone(1180, 0.22, 'square', 0.12, 900);
      tone(1770, 0.18, 'sine', 0.1, 1400, 0.005);
      noise(0.06, 0.1, 3000, 1);
    },
    save: function () {
      noise(0.12, 0.26, 700, 0.8);
      tone(200, 0.1, 'sine', 0.22, 90);
      tone(880, 0.16, 'sine', 0.08, 1320, 0.02);
    },
    dash: function () {
      noise(0.14, 0.12, 500, 0.6);
      tone(300, 0.12, 'sine', 0.07, 620);
    },
    steal: function () {
      noise(0.07, 0.2, 1300, 0.9);
      tone(240, 0.08, 'triangle', 0.18, 120);
    },
    whistle: function (long) {
      // Pea whistle: two detuned squares + breath noise, trill via vibrato-ish retune.
      const d = long ? 0.55 : 0.24;
      tone(2450, d, 'square', 0.07, 2560);
      tone(2620, d, 'square', 0.06, 2480);
      noise(d, 0.035, 3200, 3);
    },
    tick: function () {
      tone(1500, 0.05, 'sine', 0.09, 1200);
    },
    goalHorn: function () {
      tone(196, 0.5, 'sawtooth', 0.16, 196);
      tone(247, 0.5, 'sawtooth', 0.14, 247, 0.02);
      tone(392, 0.45, 'sawtooth', 0.12, 392, 0.05);
      tone(98, 0.7, 'sine', 0.2, 92);
    },
    fullTime: function () {
      tone(523, 0.18, 'square', 0.1);
      tone(659, 0.18, 'square', 0.1, 0, 0.16);
      tone(784, 0.34, 'square', 0.12, 0, 0.32);
    },
    ui: function () {
      tone(660, 0.07, 'sine', 0.12, 880);
    },

    // Crowd bed: filtered noise that swells and fades, plus a murmur LFO.
    crowd: function (on) {
      if (!ensure()) return;
      if (on === crowdOn) return;
      crowdOn = on;
      if (!crowdGain) {
        crowdGain = ctx.createGain();
        crowdGain.gain.value = 0;
        const s = ctx.createBufferSource();
        s.buffer = noiseBuf;
        s.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 420;
        f.Q.value = 0.4;
        const lfo = ctx.createOscillator();
        const lfoG = ctx.createGain();
        lfo.frequency.value = 0.37;
        lfoG.gain.value = 90;
        lfo.connect(lfoG);
        lfoG.connect(f.frequency);
        lfo.start();
        s.connect(f);
        f.connect(crowdGain);
        crowdGain.connect(master);
        s.start();
      }
      const t = ctx.currentTime;
      crowdGain.gain.cancelScheduledValues(t);
      crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
      crowdGain.gain.linearRampToValueAtTime(on && !muted ? 0.05 : 0, t + 0.6);
    },
    // Goal roar: crowd swell burst.
    roar: function () {
      if (muted || !ensure()) return;
      const t = ctx.currentTime;
      const s = ctx.createBufferSource();
      s.buffer = noiseBuf;
      s.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(300, t);
      f.frequency.exponentialRampToValueAtTime(900, t + 0.4);
      f.frequency.exponentialRampToValueAtTime(400, t + 2.2);
      f.Q.value = 0.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.3, t + 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      s.connect(f);
      f.connect(g);
      g.connect(master);
      s.start(t);
      s.stop(t + 2.5);
    },
  };
  return api;
})();
