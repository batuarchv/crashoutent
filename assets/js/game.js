// Crash Out — tiny skate runner. One canvas, three sprites, no dependencies.
// Space / ↑ / tap to ollie. Runs only while its panel is on screen.
(() => {
  const panel = document.getElementById('oyun');
  const canvas = panel?.querySelector('.game__canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const scoreEl = panel.querySelector('.game__score');
  const bestEl = panel.querySelector('.game__best');
  const hintEl = panel.querySelector('.game__hint');
  if (matchMedia('(pointer: coarse)').matches) hintEl.textContent = 'Dokun';

  const load = (src) => { const i = new Image(); i.src = src; return i; };
  const img = { skater: load('assets/img/game/skater.png'), cone: load('assets/img/game/cone.png'), barrier: load('assets/img/game/barrier.png') };

  let W = 0, H = 0, dpr = 1, ground = 0, unit = 1;
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = canvas.getBoundingClientRect();
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    unit = Math.min(1.25, H / 380, W / 460);    // sprite scale
    ground = H - 28 * unit;
    draw();
  }

  // sizes in "design px" before unit scaling (skater sprite is 152x300)
  const SK = { w: 76, h: 150 };
  const KIND = {
    cone: { w: 44, h: 60, box: [0.22, 0.12, 0.56, 0.86] },      // box: x, y, w, h fractions that collide
    barrier: { w: 96, h: 56, box: [0.06, 0.04, 0.88, 0.5] },
  };
  const GRAV = 2600, JUMP = 880;

  let state = 'idle';           // idle | run | over
  let y = 0, vy = 0, tilt = 0, speed = 0, dist = 0, score = 0, nextGap = 0, obstacles = [], dashes = [];
  let best = Number(localStorage.getItem('co-skate-best') || 0);
  bestEl.textContent = best;

  function reset() {
    y = 0; vy = 0; tilt = 0; speed = 360; dist = 0; score = 0; obstacles = []; nextGap = 380;
    dashes = Array.from({ length: 30 }, (_, i) => ({ x: i * 90 + Math.random() * 40, w: 10 + Math.random() * 26 }));
    scoreEl.textContent = '0';
  }
  reset();

  function ollie() {
    if (state !== 'run') { reset(); state = 'run'; hintEl.classList.add('is-off'); last = performance.now(); loop(last); return; }
    if (y === 0) { vy = JUMP; }
  }

  function spawn() {
    const second = forceCone;
    const kind = second || Math.random() < 0.62 || speed < 420 ? 'cone' : 'barrier';
    obstacles.push({ kind, x: W / unit + 40 });
    const min = 260 + speed * 0.42, spread = 260 + speed * 0.3;
    nextGap = min + Math.random() * spread;
    forceCone = false;
    // now and then two cones close together, cleared in one jump
    if (kind === 'cone' && !second && speed > 500 && Math.random() < 0.18) { nextGap = 105 + Math.random() * 25; forceCone = true; }
  }
  let forceCone = false;

  function hit(o) {
    const k = KIND[o.kind];
    const sx = 70 + SK.w * 0.28, sw = SK.w * 0.44, sh = SK.h * 0.9; // skater body + board, a bit forgiving
    const sTop = -y - sh, sBottom = -y;
    const ox = o.x + k.w * k.box[0], ow = k.w * k.box[2];
    const oTop = -k.h + k.h * k.box[1];
    return sx < ox + ow && sx + sw > ox && sBottom > oTop && sTop < 0;
  }

  let last = 0, raf = 0;
  function loop(t) {
    const dt = Math.min(0.033, (t - last) / 1000); last = t;
    if (state === 'run') step(dt);
    draw();
    if (state === 'run' && visible) raf = requestAnimationFrame(loop);
  }

  function step(dt) {
    speed = Math.min(900, speed + dt * 9);
    const dx = speed * dt;
    dist += dx;
    // physics
    vy -= GRAV * dt; y += vy * dt;
    if (y <= 0) { y = 0; vy = 0; }
    tilt = y > 0 ? Math.max(-0.22, Math.min(0.22, -vy / 3400)) : tilt * 0.8;
    // world
    nextGap -= dx;
    if (nextGap <= 0) spawn();
    obstacles.forEach((o) => { o.x -= dx; });
    obstacles = obstacles.filter((o) => o.x > -140);
    dashes.forEach((d) => { d.x -= dx; if (d.x < -40) { d.x += 30 * 90; d.w = 10 + Math.random() * 26; } });
    const s = Math.floor(dist / 40);
    if (s !== score) { score = s; scoreEl.textContent = score; }
    if (obstacles.some(hit)) over();
  }

  function over() {
    state = 'over';
    if (score > best) { best = score; localStorage.setItem('co-skate-best', best); bestEl.textContent = best; }
    hintEl.classList.remove('is-off');
    panel.classList.add('is-over');
    setTimeout(() => panel.classList.remove('is-over'), 500);
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.translate(0, ground);
    // ground line + passing dashes
    ctx.fillStyle = 'rgba(221,221,221,0.9)';
    ctx.fillRect(0, 0, W, 1);
    ctx.fillStyle = 'rgba(221,221,221,0.28)';
    dashes.forEach((d) => ctx.fillRect(d.x * unit, 10 * unit, d.w * unit, 1));
    ctx.scale(unit, unit);
    // obstacles
    obstacles.forEach((o) => { const k = KIND[o.kind]; ctx.drawImage(img[o.kind], o.x, -k.h, k.w, k.h); });
    // shadow
    const sh = Math.max(0.25, 1 - y / 260);
    ctx.fillStyle = `rgba(221,221,221,${0.08 * sh})`;
    ctx.beginPath(); ctx.ellipse(70 + SK.w / 2, 2, SK.w * 0.5 * sh, 4, 0, 0, Math.PI * 2); ctx.fill();
    // skater: pivots around the board's back wheel while in the air (an ollie kicks the nose up)
    ctx.save();
    ctx.translate(70 + SK.w * 0.25, -y);
    ctx.rotate(tilt);
    if (state === 'over') ctx.rotate(0.35);
    ctx.drawImage(img.skater, -SK.w * 0.25, -SK.h, SK.w, SK.h);
    ctx.restore();
    ctx.restore();
  }

  // input — keys only while the game panel is the one on screen
  let visible = false;
  addEventListener('keydown', (e) => {
    if (!visible || e.repeat) return;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); ollie(); }
  });
  canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); ollie(); });

  new IntersectionObserver(([en]) => {
    visible = en.isIntersecting && en.intersectionRatio > 0.5;
    if (visible && state === 'run') { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop); }
  }, { threshold: [0, 0.5, 1] }).observe(panel);

  addEventListener('resize', resize);
  Promise.all(Object.values(img).map((i) => i.decode().catch(() => {}))).then(resize);
  resize();
})();
