// Crash Out Entertainment — page interactions (no dependencies). The 3D icon lives in hero3d.js.
(() => {
  const root = document.documentElement;
  root.classList.add('js');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // If the 3D module never loads (offline CDN, old browser), show the flat icon.
  setTimeout(() => { if (!window.__co3d) root.classList.add('no-3d'); }, 4000);

  /* ---------- panels: reveal + active dot / nav link ---------- */
  const panels = [...document.querySelectorAll('.panel')];
  const links = [...document.querySelectorAll('.dots a, .nav__links a')];
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('in');
      const id = '#' + entry.target.id;
      links.forEach((a) => a.classList.toggle('is-on', a.getAttribute('href') === id));
    });
  }, { threshold: 0.55 });
  panels.forEach((p) => io.observe(p));

  /* ---------- mascot: click to change its mood (the 9 mascot types) ---------- */
  const btn = document.querySelector('.nights__mascot');
  const img = btn?.querySelector('img');
  if (btn && img) {
    const types = ['03', '04', '01', '02', '05', '06', '07', '08', '09'];
    types.forEach((t) => { const i = new Image(); i.src = `assets/img/maskot/tip${t}.png`; });
    let n = 0;
    btn.addEventListener('click', () => {
      n = (n + 1) % types.length;
      img.src = `assets/img/maskot/tip${types[n]}.png`;
      btn.toggleAttribute('data-badge', Number(types[n]) >= 5);
      if (!reduced) { btn.classList.remove('is-pop'); void btn.offsetWidth; btn.classList.add('is-pop'); }
    });
  }

  /* ---------- newsletter ---------- */
  // Addresses go to the company's Google Form (the form's action + the input's entry name);
  // without JS the form still posts there directly. Google Forms sends no CORS headers, so the
  // post is "no-cors": we can't read the reply, only that the request left the browser.
  const form = document.querySelector('.news__form');
  if (form) {
    const box = form.closest('.news');
    const input = form.querySelector('input[type=email]');
    const status = form.querySelector('.news__status');
    const say = (cls, text) => {
      box.classList.remove('is-error', 'is-busy', 'is-done');
      if (cls) box.classList.add(cls);
      status.textContent = text;
    };
    const valid = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
    input.addEventListener('input', () => { if (box.classList.contains('is-error')) say('', ''); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const mail = input.value.trim();
      if (form.website.value) return say('is-done', 'Listedesin.');   // bot filled the hidden field
      if (!valid(mail)) { say('is-error', 'Geçerli bir e-posta yaz.'); input.focus(); return; }
      say('is-busy', '');
      try {
        const body = new URLSearchParams({ [input.name]: mail });
        await fetch(form.action, { method: 'POST', mode: 'no-cors', body });
        say('is-done', 'Listedesin.');
        try { localStorage.setItem('co-news', '1'); } catch {}
      } catch {
        say('is-error', 'Bağlantı hatası, tekrar dene.');
      }
    });
  }
})();
