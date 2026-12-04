// The shared scoreboard. Scores go into a Google Form (the same way the newsletter signs people up)
// and come back from the form's response sheet, published as CSV. Anything read back is shown as
// plain text, trimmed and range-checked, so a bad row can't break the page.
const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLScyb5EKL11tqxGb2d0Eb00bpmTfSBedY3UPeAJptcKht2-Zhg/formResponse';
const ENTRY = { nick: 'entry.519810729', score: 'entry.645205969', up: 'entry.1012390276', mode: 'entry.592436685' };
const CSV = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTF-_j_xL0jznrUKNCAuCxusD6RNeu4XKn1ipu5oJhQxuNr7cV0GFh3DZrDHYYFxjfydGBH0Rlrl8bm/pub?output=csv';
const NICK_KEY = 'co-skate3d-nick', SENT_KEY = 'co-skate3d-sent', MAIL_KEY = 'co-skate3d-mail';
// the site's newsletter form: the address goes there and never into the public score sheet
const NEWS = 'https://docs.google.com/forms/d/e/1FAIpQLSfABCB4MkgnIlabi3_ayjo8Ag44yemJYLarTpB5lGS5A8LDbQ/formResponse', NEWS_ENTRY = 'entry.649034519';
const validMail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const MAX_SCORE = 50000000;

export const boardReady = () => Boolean(FORM && CSV && ENTRY.nick);

function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const cleanNick = (s) => String(s || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);

export function buildBoard(panel, game) {
  const el = panel.querySelector('.game__board');
  const rowsEl = el.querySelector('.game__rows'), note = el.querySelector('.game__board-note');
  const form = el.querySelector('.game__submit'), input = form.querySelector('[name=nick]'), mailIn = form.querySelector('[name=mail]'), scoreLine = form.querySelector('.game__submit-score');
  const tabs = [...el.querySelectorAll('[data-bm]')];
  let mode = 'easy', cache = null, cacheAt = 0, mine = null, sent = {};
  try { sent = JSON.parse(localStorage.getItem(SENT_KEY) || '{}'); } catch { sent = {}; }
  input.value = localStorage.getItem(NICK_KEY) || '';
  mailIn.value = localStorage.getItem(MAIL_KEY) || '';

  async function load(force) {
    if (!boardReady()) return [];
    if (cache && !force && Date.now() - cacheAt < 20000) return cache;
    const res = await fetch(`${CSV}${CSV.includes('?') ? '&' : '?'}t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status);
    const rows = parseCsv(await res.text()).slice(1);
    // columns: timestamp, nick, score, uptime, mode; keep each nick's best per mode
    const bestOf = new Map();
    for (const r of rows) {
      const nick = cleanNick(r[1]), score = Math.floor(Number(r[2])), up = Math.floor(Number(r[3])) || 0, m = r[4] === 'pro' ? 'pro' : 'easy';
      if (!nick || !Number.isFinite(score) || score <= 0 || score > MAX_SCORE) continue;
      const k = `${m}|${nick.toLowerCase()}`, o = bestOf.get(k);
      if (!o || score > o.score) bestOf.set(k, { nick, score, up: Math.min(up, 360000), mode: m });
    }
    cache = [...bestOf.values()].sort((a, b) => b.score - a.score);
    cacheAt = Date.now();
    return cache;
  }
  function li(cls, text) { const s = document.createElement('span'); s.className = cls; s.textContent = text; return s; }
  async function render(force) {
    tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.bm === mode)));
    rowsEl.textContent = '';
    if (!boardReady()) { const e = document.createElement('li'); e.className = 'empty'; e.textContent = 'Ortak skor tablosu çok yakında.'; rowsEl.append(e); return; }
    const wait = document.createElement('li'); wait.className = 'empty'; wait.textContent = 'Yükleniyor…'; rowsEl.append(wait);
    let list;
    try { list = (await load(force)).filter((r) => r.mode === mode).slice(0, 20); }
    catch { wait.textContent = 'Tablo şu an açılmadı, sonra tekrar dene.'; return; }
    rowsEl.textContent = '';
    if (!list.length) { const e = document.createElement('li'); e.className = 'empty'; e.textContent = 'Henüz skor yok. İlk sen ol.'; rowsEl.append(e); return; }
    const me = cleanNick(input.value).toLowerCase();
    for (const r of list) {
      const row = document.createElement('li');
      if (me && r.nick.toLowerCase() === me) row.classList.add('is-me');
      row.append(li('n', r.nick), li('s', r.score.toLocaleString('tr-TR')), li('u', game.fmtTime(r.up)));
      rowsEl.append(row);
    }
  }
  function showForm() {
    mine = game.mine();
    const can = boardReady() && mine.score > 0 && mine.score > (sent[mine.mode] || 0);
    form.hidden = !can;
    if (can) scoreLine.textContent = `En iyin: ${mine.score.toLocaleString('tr-TR')} puan · rekor ${game.fmtTime(mine.up)} · ${mine.mode === 'pro' ? 'Pro' : 'Kolay'}`;
  }
  function open(focusForm) {
    mode = game.mode();
    el.hidden = false; game.open();
    showForm(); render();
    note.textContent = '';
    (focusForm && !form.hidden ? input : el.querySelector('.game__board-close')).focus({ preventScroll: true });
  }
  function close() { el.hidden = true; game.close(); }
  tabs.forEach((t) => t.addEventListener('click', () => { mode = t.dataset.bm; render(); }));
  el.querySelector('.game__board-close').addEventListener('click', close);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nick = cleanNick(input.value);
    const mail = mailIn.value.trim();
    if (nick.length < 2) { note.textContent = 'En az 2 harflik bir takma ad yaz.'; input.focus(); return; }
    if (!validMail(mail)) { note.textContent = 'Geçerli bir e-posta yaz.'; mailIn.focus(); return; }
    localStorage.setItem(NICK_KEY, nick); localStorage.setItem(MAIL_KEY, mail);
    const btn = form.querySelector('button'); btn.disabled = true;
    const body = new URLSearchParams({ [ENTRY.nick]: nick, [ENTRY.score]: String(mine.score), [ENTRY.up]: String(Math.floor(mine.up)), [ENTRY.mode]: mine.mode });
    try {
      await fetch(FORM, { method: 'POST', mode: 'no-cors', body });   // Google Forms answers without CORS headers
      if (localStorage.getItem('co-news-mail') !== mail) {              // sign up once per address
        await fetch(NEWS, { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ [NEWS_ENTRY]: mail }) });
        localStorage.setItem('co-news-mail', mail); localStorage.setItem('co-news', '1');
      }
      sent[mine.mode] = mine.score; localStorage.setItem(SENT_KEY, JSON.stringify(sent));
      note.textContent = 'Gönderildi, bültene de eklendin. Tablo birkaç saniyede güncellenir.';
      form.hidden = true;
      // show it straight away, then read the sheet again
      if (cache) { cache = cache.filter((r) => !(r.mode === mine.mode && r.nick.toLowerCase() === nick.toLowerCase() && r.score < mine.score)); if (!cache.some((r) => r.mode === mine.mode && r.nick.toLowerCase() === nick.toLowerCase())) cache.push({ nick, score: mine.score, up: mine.up, mode: mine.mode }); cache.sort((a, b) => b.score - a.score); }
      mode = mine.mode; render();
      setTimeout(() => { if (!el.hidden) render(true); }, 6000);
    } catch { note.textContent = 'Gönderilemedi, bağlantını kontrol et.'; }
    btn.disabled = false;
  });
  return {
    open, close,
    // after a run with a new personal best, open the board with the form ready
    offer() { const m = game.mine(); if (boardReady() && m.score > (sent[m.mode] || 0)) open(true); },
  };
}
