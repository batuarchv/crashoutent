// Sound for the skate park, made on the fly with WebAudio: no files to load. Wheels on concrete,
// the pop of an ollie, landings, a grind, flips, the bank chime, bombs, letters, the till and the
// metro horn. Starts silent until the first key or tap (browsers ask for that) and can be muted.
const KEY = 'co-skate3d-sound';

export function buildSfx() {
  let ctx = null, out = null, noise = null;
  let muted = localStorage.getItem(KEY) === 'off';
  let roll = null, grind = null, rainL = null;
  // recording: an offline context, the video's clock and a gate (sound off while a shot is set up off camera)
  let clock = null, gate = () => true;

  function unlock() {
    if (ctx) { if (ctx.state === 'suspended' && !clock) ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    setup(new AC());
  }
  function setup(c) {
    ctx = c;
    out = ctx.createGain();
    out.gain.value = muted ? 0 : 0.55;
    const comp = ctx.createDynamicsCompressor();
    out.connect(comp).connect(ctx.destination);
    // two seconds of white noise, reused by every noisy sound
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    roll = loop(380, 0.9);
    grind = loop(2600, 6);
    rainL = loop(5200, 0.5);
  }
  // a looping filtered noise whose level follows the game (wheels, grind)
  function loop(freq, q) {
    const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f).connect(g).connect(out); src.start();
    return { f, g };
  }
  const now = () => (clock ? clock() : ctx.currentTime);
  function env(g, t, a, peak, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  function burst({ freq = 1000, q = 1, type = 'bandpass', dur = 0.2, peak = 0.5, sweep = 0, delay = 0 }) {
    const t = now() + delay;
    const src = ctx.createBufferSource(); src.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * sweep), t + dur);
    const g = ctx.createGain(); env(g, t, 0.005, peak, dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
  }
  function tone({ freq = 440, to = 0, type = 'sine', dur = 0.2, peak = 0.3, delay = 0, a = 0.005 }) {
    const t = now() + delay;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain(); env(g, t, a, peak, dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
  }

  const SOUNDS = {
    pop() { burst({ freq: 1800, q: 2, dur: 0.07, peak: 0.9 }); tone({ freq: 190, to: 70, dur: 0.09, peak: 0.5 }); },
    land(k = 1) { burst({ freq: 260, q: 0.8, type: 'lowpass', dur: 0.22, peak: 0.6 * k }); tone({ freq: 90, to: 45, dur: 0.16, peak: 0.45 * k }); },
    flip() { burst({ freq: 900, q: 1.5, dur: 0.28, peak: 0.25, sweep: 3 }); },
    grindOn() { burst({ freq: 3200, q: 3, dur: 0.12, peak: 0.5 }); },
    bank(big) {
      const notes = big ? [523, 659, 784, 1046] : [659, 988];
      notes.forEach((n, i) => tone({ freq: n, type: 'triangle', dur: 0.32, peak: 0.16, delay: i * 0.07 }));
    },
    // the screen breaking: a crack, then the pieces tinkling down
    shatter() {
      burst({ freq: 4200, q: 0.7, type: 'highpass', dur: 0.4, peak: 0.55 });
      burst({ freq: 1500, q: 1.2, dur: 0.12, peak: 0.4 });
      for (let i = 0; i < 14; i++) {
        const d = 0.28 + i * 0.05 + Math.random() * 0.12;
        tone({ freq: 2600 + Math.random() * 4200, dur: 0.06 + Math.random() * 0.14, peak: 0.035 + Math.random() * 0.03, delay: d });
        if (i % 2) burst({ freq: 6500 + Math.random() * 2500, q: 5, dur: 0.04, peak: 0.18, delay: d + 0.01 });
      }
    },
    bail() { burst({ freq: 400, q: 0.7, type: 'lowpass', dur: 0.5, peak: 0.7 }); burst({ freq: 2400, q: 2, dur: 0.18, peak: 0.25, delay: 0.05 }); },
    boom(k = 1) {
      burst({ freq: 900, q: 0.6, type: 'lowpass', dur: 1.6 + (1 - k), peak: 1 * k, sweep: 0.08 });
      tone({ freq: 70, to: 28, dur: 1.1 + (1 - k), peak: 0.8 * k, type: 'sine' });
    },
    letter() { tone({ freq: 880, type: 'square', dur: 0.09, peak: 0.08 }); tone({ freq: 1320, type: 'square', dur: 0.14, peak: 0.08, delay: 0.08 }); },
    crash() { [523, 659, 784, 1046, 1318].forEach((n, i) => tone({ freq: n, type: 'square', dur: 0.18, peak: 0.07, delay: i * 0.08 })); },
    buy() { tone({ freq: 1568, type: 'triangle', dur: 0.5, peak: 0.18 }); tone({ freq: 2093, type: 'triangle', dur: 0.6, peak: 0.12, delay: 0.09 }); },
    deny() { tone({ freq: 180, type: 'square', dur: 0.18, peak: 0.08 }); },
    mission() { [392, 523, 659, 784].forEach((n, i) => tone({ freq: n, type: 'triangle', dur: 0.4, peak: 0.15, delay: i * 0.09 })); },
    horn() {
      // two-tone metro horn, far off
      for (const [f, d] of [[311, 0], [370, 0], [311, 0.75], [370, 0.75]]) tone({ freq: f, type: 'sawtooth', dur: 0.6, peak: 0.05, delay: d, a: 0.06 });
    },
    click() { tone({ freq: 1200, type: 'square', dur: 0.03, peak: 0.05 }); },
  };

  return {
    unlock,
    get muted() { return muted; },
    setMuted(v) {
      muted = v;
      localStorage.setItem(KEY, v ? 'off' : 'on');
      if (out) out.gain.setTargetAtTime(v ? 0 : 0.55, now(), 0.05);
    },
    play(name, ...args) { if (ctx && !muted && (clock ? gate() : ctx.state === 'running')) SOUNDS[name]?.(...args); },
    capture(c, clk, g) { clock = clk; gate = g || gate; setup(c); },
    // called every frame: wheels follow the speed on the ground, the grind loop follows the rail
    update(rolling, speed, grinding, slow, wet = 0) {
      if (!ctx) return;
      const t = now();
      if (clock && !gate()) rolling = grinding = false;
      const r = rolling && !slow ? Math.min(1, speed / 12) : 0;
      roll.g.gain.setTargetAtTime(r * 0.35, t, 0.06);
      roll.f.frequency.setTargetAtTime(240 + r * 380, t, 0.1);
      grind.g.gain.setTargetAtTime(grinding && !slow ? 0.22 : 0, t, 0.04);
      rainL.g.gain.setTargetAtTime(wet * 0.16, t, 0.5);
    },
  };
}
