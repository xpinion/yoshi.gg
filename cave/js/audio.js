// Little sound effects made on the fly (no sound files needed).
FC.Audio = (() => {
  let ctx = null, master = null;
  function unlock() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = 0.35; master.connect(ctx.destination);
      } catch (e) { return; }
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  function tone(freq, dur, type = 'square', vol = 0.3, slide = 0, delay = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol = 0.3, freq = 1200, delay = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + delay, n = Math.floor(ctx.sampleRate * dur);
    const b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ctx.createBufferSource(); s.buffer = b;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(master); s.start(t);
  }
  const SFX = {
    swing: () => noise(0.12, 0.5, 1800),
    hit: () => { tone(220, 0.1, 'square', 0.22, -120); noise(0.08, 0.3, 600); },
    cut: () => noise(0.15, 0.4, 900),
    gem: () => { tone(988, 0.08, 'triangle', 0.25); tone(1318, 0.12, 'triangle', 0.25, 0, 0.07); },
    heart: () => [660, 880, 1100].forEach((f, i) => tone(f, 0.12, 'triangle', 0.22, 0, i * 0.08)),
    hurt: () => tone(300, 0.25, 'sawtooth', 0.22, -200),
    die: () => tone(400, 0.7, 'sawtooth', 0.22, -340),
    text: () => tone(520 + Math.random() * 80, 0.03, 'square', 0.04),
    select: () => tone(700, 0.07, 'square', 0.12),
    confirm: () => { tone(523, 0.08, 'square', 0.14); tone(784, 0.12, 'square', 0.14, 0, 0.08); },
    item: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.22, 0, i * 0.1)),
    door: () => { tone(70, 0.8, 'sawtooth', 0.18, -20); noise(0.8, 0.15, 200); },
    drip: () => tone(1400 + Math.random() * 600, 0.06, 'sine', 0.05, -600),
    fall: () => tone(900, 1.4, 'sine', 0.2, -800),
    crack: () => { noise(0.6, 0.7, 300); tone(90, 0.5, 'sawtooth', 0.2, -40); },
  };
  return { unlock, sfx: (n) => { try { if (SFX[n]) SFX[n](); } catch (e) { /* no sound */ } } };
})();
