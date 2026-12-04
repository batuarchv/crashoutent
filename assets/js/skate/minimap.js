// A small north-up map in the corner: the lot, the yard and its deck, the park and its fountain,
// the metro and the sewer under the street (dashed, solid while you are down there), the shop door,
// you as an arrow, the current mission target and any bonus that has dropped.
const X0 = -30, X1 = 64, Z0 = -70, Z1 = 44;

export function buildMinimap(canvas, { A, zones, door }) {
  const ctx = canvas.getContext('2d');
  const W = X1 - X0, Hh = Z1 - Z0;
  let size = 0, s = 1, dpr = 1;
  const base = document.createElement('canvas');
  const px = (x) => (x - X0) * s, pz = (z) => (z - Z0) * s;
  const rect = (g, r, fill, stroke, dash) => {
    g.beginPath(); g.rect(px(r[0]), pz(r[1]), (r[2] - r[0]) * s, (r[3] - r[1]) * s);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.setLineDash(dash || []); g.strokeStyle = stroke; g.lineWidth = 1 * dpr; g.stroke(); g.setLineDash([]); }
  };
  function drawBase(under) {
    base.width = canvas.width; base.height = canvas.height;
    const g = base.getContext('2d');
    g.clearRect(0, 0, base.width, base.height);
    rect(g, [-A, -A, A, A], 'rgba(120,114,106,0.55)', 'rgba(221,221,221,0.35)');           // the lot
    rect(g, zones.yard, 'rgba(100,95,90,0.5)', 'rgba(221,221,221,0.3)');
    rect(g, zones.deck, 'rgba(160,152,140,0.55)');
    rect(g, zones.park, 'rgba(46,74,41,0.7)', 'rgba(221,221,221,0.3)');
    g.beginPath(); g.arc(px(zones.fountain[0]), pz(zones.fountain[1]), 3.5 * s, 0, Math.PI * 2); g.fillStyle = 'rgba(90,150,200,0.9)'; g.fill();
    const op = under ? 0.9 : 0.45;
    rect(g, zones.metro, under ? 'rgba(40,52,90,0.75)' : null, `rgba(120,150,255,${op})`, under ? null : [3 * dpr, 3 * dpr]);
    rect(g, zones.passage, under ? 'rgba(40,52,90,0.75)' : null, `rgba(120,150,255,${op})`, under ? null : [3 * dpr, 3 * dpr]);
    rect(g, zones.sewer, under ? 'rgba(52,70,40,0.75)' : null, `rgba(150,190,110,${op})`, under ? null : [3 * dpr, 3 * dpr]);
    // the shop door: a red mark in the west wall
    g.fillStyle = '#c8191d'; g.fillRect(px(-A) - 2 * dpr, pz(door.z0), 4 * dpr, (door.z1 - door.z0) * s);
  }
  let lastUnder = null;
  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1);
    size = canvas.clientWidth || 120;
    canvas.width = Math.round(size * dpr); canvas.height = Math.round(size * (Hh / W) * dpr);
    canvas.style.height = `${size * (Hh / W)}px`;
    s = canvas.width / W;
    lastUnder = null;
  }
  resize();
  function dot(x, z, r, fill, ring) {
    ctx.beginPath(); ctx.arc(px(x), pz(z), r * dpr, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill();
    if (ring) { ctx.strokeStyle = ring; ctx.lineWidth = 1.5 * dpr; ctx.stroke(); }
  }
  // p: player position, yaw: facing, target/bonus: {x,z} or null, t: time (for the pulse)
  function draw(p, yaw, target, bonus, t) {
    const under = p.y < -2;
    if (under !== lastUnder) { drawBase(under); lastUnder = under; }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(base, 0, 0);
    if (target) dot(target.x, target.z, 3 + Math.sin(t * 6) * 1, '#ff5a1f', 'rgba(0,0,0,0.6)');
    if (bonus) dot(bonus.x, bonus.z, 3.2, '#ffd25a', '#000');
    // you: an arrow pointing the way you face
    const x = px(p.x), y = pz(p.z), r = 5 * dpr;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    ctx.beginPath();
    ctx.moveTo(x + fx * r * 1.4, y + fz * r * 1.4);
    ctx.lineTo(x - fx * r * 0.8 + fz * r * 0.8, y - fz * r * 0.8 - fx * r * 0.8);
    ctx.lineTo(x - fx * r * 0.4, y - fz * r * 0.4);
    ctx.lineTo(x - fx * r * 0.8 - fz * r * 0.8, y - fz * r * 0.8 + fx * r * 0.8);
    ctx.closePath();
    ctx.fillStyle = '#f1ece4'; ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1 * dpr; ctx.stroke();
  }
  return { draw, resize };
}
