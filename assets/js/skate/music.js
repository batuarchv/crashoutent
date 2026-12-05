// In-game music: the tracks listed in assets/music/playlist.json (made by scripts/music/convert.mjs,
// which turns each song into an 8-bit console-style file), shuffled, one after another.
// It streams through an <audio> element into WebAudio so the level can be set on iPhones too
// (iOS ignores audio.volume), sits under the sound effects, dips while the game is paused
// and follows the mute switch. Nothing plays until the first tap or key (browsers ask for that).
const KEY = 'co-skate3d-music';
const LIST = 'assets/music/playlist.json';

export function buildMusic() {
  let tracks = [], order = [], at = -1;
  let on = localStorage.getItem(KEY) !== 'off';
  let muted = false, duck = 1, started = false;
  let ctx = null, gain = null;
  const audio = new Audio();
  audio.preload = 'none';
  audio.crossOrigin = 'anonymous';
  audio.setAttribute('playsinline', '');
  const listeners = new Set();
  const emit = () => listeners.forEach((f) => f(current()));

  const ready = fetch(LIST, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : { tracks: [] })).then((j) => {
    tracks = (j.tracks || []).filter((t) => t && t.file);
    order = tracks.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [order[i], order[k]] = [order[k], order[i]]; }
  }).catch(() => { tracks = []; });

  const LEVEL = 0.5;
  function level() { return on && !muted ? LEVEL * duck : 0; }
  function applyLevel(fast) {
    if (gain) gain.gain.setTargetAtTime(level(), ctx.currentTime, fast ? 0.05 : 0.35);
    else audio.volume = Math.min(1, level() * 2);
  }
  function current() { return at >= 0 && tracks.length ? tracks[order[at % order.length]] : null; }
  function load(i) {
    at = i;
    const t = current();
    if (!t) return;
    audio.src = t.file;
    if (on && started) audio.play().catch(() => {});
    emit();
  }
  audio.addEventListener('ended', () => load(at + 1));
  audio.addEventListener('error', () => { if (tracks.length > 1) setTimeout(() => load(at + 1), 400); });

  // the first tap: build the WebAudio path and start the first song
  async function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        try {
          ctx = new AC();
          gain = ctx.createGain(); gain.gain.value = 0;
          ctx.createMediaElementSource(audio).connect(gain).connect(ctx.destination);
        } catch { ctx = null; gain = null; }
      }
    }
    if (ctx?.state === 'suspended') ctx.resume();
    if (started) return;
    started = true;
    await ready;
    if (!tracks.length) return;
    if (at < 0) load(0);
    else if (on) audio.play().catch(() => {});
    applyLevel();
  }

  return {
    unlock,
    get on() { return on; },
    get count() { return tracks.length; },
    ready,
    current,
    onTrack(f) { listeners.add(f); return () => listeners.delete(f); },
    setOn(v) {
      on = v; localStorage.setItem(KEY, v ? 'on' : 'off');
      if (v && started && tracks.length) { if (at < 0) load(0); else audio.play().catch(() => {}); }
      applyLevel(true);
      if (!v) setTimeout(() => { if (!on) audio.pause(); }, 400);
    },
    setMuted(v) { muted = v; applyLevel(true); },
    // 1 while riding, lower under menus and the pause screen
    setDuck(v) { if (v !== duck) { duck = v; applyLevel(); } },
    next() { if (tracks.length) { if (!started) started = true; load(at + 1); applyLevel(); } },
  };
}
