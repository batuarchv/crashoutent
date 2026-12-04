// Missions: one goal at a time across the whole park, each paying a bonus into the shop wallet.
// Progress is kept in the browser, so the next visit picks up where you left off.
const KEY = 'co-skate3d-missions';

export const MISSIONS = [
  { id: 'deck', text: 'Üst kata çık', bonus: 300 },
  { id: 'metro', text: 'Merdivenden metroya in', bonus: 400 },
  { id: 'sewer', text: 'Lağıma gir, kanalda sür', bonus: 500 },
  { id: 'track', text: 'Metro raylarında grind', bonus: 600 },
  { id: 'hops', text: 'Bombaların üstünden atla', n: 3, bonus: 500 },
  { id: 'drop', text: 'Üst kattan sokağa atla', bonus: 700 },
  { id: 'crash', text: 'C-R-A-S-H harflerini topla', bonus: 800 },
  { id: 'combo', text: 'Tek komboda 5.000 puan bankala', bonus: 1000 },
  { id: 'up', text: '1 dakika düşmeden kal', bonus: 1000 },
  { id: 'train', text: 'Metro geçerken rayların üstünden atla', bonus: 1500 },
  { id: 'park', text: 'Karşı perondan parka çık, fıskiyeye uğra', bonus: 800 },
  { id: 'walk', text: 'Parkta kaykayı eline al, yürü (B)', bonus: 400 },
];

export function loadMissions() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { saved = {}; }
  const st = { i: Math.min(MISSIONS.length, saved.i | 0), n: saved.n | 0 };
  const save = () => localStorage.setItem(KEY, JSON.stringify(st));
  return {
    get current() { return MISSIONS[st.i] || null; },
    get index() { return st.i; },
    get count() { return st.n; },
    // an event happened; returns the finished mission when it completes the current one
    hit(id, amount = 1) {
      const m = MISSIONS[st.i];
      if (!m || m.id !== id) return null;
      st.n += amount;
      if (st.n < (m.n || 1)) { save(); return { progress: true }; }
      st.i += 1; st.n = 0; save();
      return m;
    },
  };
}
