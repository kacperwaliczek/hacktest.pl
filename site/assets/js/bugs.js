// Polowanie na bugi: co jakiś czas przez ekran przelatuje pikselowy robaczek.
// Kliknięcie = mały wybuch + punkt. Wyłączone przy "ograniczonym ruchu" w systemie.
import { store } from './util.js?v=7';

const SVG_NS = 'http://www.w3.org/2000/svg';

// Oryginalne sprite'y robaczków 13x11, dwie klatki animacji nóżek. x = ciało, e = oczy
const SPRITES = [
  [ // żuczek
    ['...x.....x...', '....x...x....', '...xxxxxxx...', '..xxexxxexx..', 'x.xxxxxxxxx.x', '.xxxxxxxxxxx.', '..xxxxxxxxx..', '..xxx.x.xxx..', '.x.x.....x.x.', 'x...x...x...x', '.............'],
    ['...x.....x...', '....x...x....', '...xxxxxxx...', '..xxexxxexx..', '..xxxxxxxxx..', 'xxxxxxxxxxxxx', '..xxxxxxxxx..', '..xxx.x.xxx..', '..x.x...x.x..', '.x.........x.', '.............'],
  ],
  [ // pajączek
    ['.....xxx.....', '...xxxxxxx...', '..xxexxxexx..', 'x.xxxxxxxxx.x', '.xxxxxxxxxxx.', 'x..xxxxxxx..x', '..x.xxxxx.x..', '.x...x.x...x.', 'x....x.x....x', '.............', '.............'],
    ['.....xxx.....', '...xxxxxxx...', '..xxexxxexx..', '..xxxxxxxxx..', 'xxxxxxxxxxxxx', '...xxxxxxx...', '.xx.xxxxx.xx.', 'x....x.x....x', '.....x.x.....', '.............', '.............'],
  ],
  [ // mrówka
    ['..x.......x..', '...x.....x...', '....xxxxx....', '...xexxxex...', '....xxxxx....', '.x..xxxxx..x.', '..xxxxxxxxx..', '.x.xxxxxxx.x.', 'x...xxxxx...x', '....x...x....', '...x.....x...'],
    ['..x.......x..', '...x.....x...', '....xxxxx....', '...xexxxex...', '....xxxxx....', 'x...xxxxx...x', '.xxxxxxxxxxx.', '...xxxxxxx...', '.xx.xxxxx.xx.', 'x...x...x...x', '.............'],
  ],
];
const COLORS = ['#a7f070', '#e99cf0', '#73eff7', '#ef7d57', '#ffcd75'];
const EYE = '#1a1c2c';

function frameGroup(rows, color) {
  const g = document.createElementNS(SVG_NS, 'g');
  rows.forEach((r, y) => {
    for (let x = 0; x < r.length; x++) {
      if (r[x] === '.') continue;
      const rect = document.createElementNS(SVG_NS, 'rect');
      rect.setAttribute('x', x); rect.setAttribute('y', y); rect.setAttribute('width', 1); rect.setAttribute('height', 1);
      rect.setAttribute('fill', r[x] === 'e' ? EYE : color);
      g.append(rect);
    }
  });
  return g;
}

function bugSvg(kind, color) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 13 11');
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  const [a, b] = SPRITES[kind].map(f => frameGroup(f, color));
  b.style.display = 'none';
  svg.append(a, b);
  svg._frames = [a, b];
  return svg;
}

/* ---------------- warstwa na stronie (przewija się razem z treścią) ---------------- */
let layer = null;
function getLayer() {
  if (layer) return layer;
  layer = document.createElement('div');
  layer.className = 'bug-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  return layer;
}

/* ---------------- licznik ---------------- */
let score = +(store.get('ht-bugs') || 0) || 0;
let hud = null;
function ensureHud() {
  if (hud) return hud;
  hud = document.createElement('div');
  hud.className = 'bughud';
  hud.setAttribute('role', 'status');
  hud.title = 'Złapane bugi';
  hud.append(bugSvg(0, COLORS[0]), document.createTextNode('BUGS '), document.createElement('b'));
  document.body.append(hud);
  return hud;
}
function renderHud(bump) {
  const h = ensureHud();
  h.querySelector('b').textContent = String(score).padStart(2, '0');
  if (bump) { h.classList.add('bump'); setTimeout(() => h.classList.remove('bump'), 180); }
}

const MILESTONES = {
  5: '5 bugów złapanych. W Twojej aplikacji też mogą się ukrywać.',
  15: '15 bugów! Masz oko pentestera.',
  30: '30 bugów. Czas na prawdziwy pentest? ;)',
};
function toast(msg) {
  const t = document.getElementById('toast'); if (!t) return;
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, 4500);
}

/* ---------------- wybuch ---------------- */
function explode(x, y, color) {
  const L = getLayer();
  const parts = 14;
  for (let i = 0; i < parts; i++) {
    const p = document.createElement('div');
    p.className = 'bug-px';
    p.style.background = i % 4 === 0 ? '#f4f4f4' : color;
    p.style.left = (x - 3) + 'px'; p.style.top = (y - 3) + 'px';
    L.append(p);
    const ang = (Math.PI * 2 * i) / parts + Math.random() * 0.4;
    const dist = 24 + Math.random() * 38;
    p.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${Math.cos(ang) * dist}px, ${Math.sin(ang) * dist}px) scale(.3)`, opacity: 0 },
    ], { duration: 520 + Math.random() * 200, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => p.remove();
  }
  const pts = document.createElement('div');
  pts.className = 'bug-pts'; pts.textContent = '+1';
  pts.style.left = (x - 8) + 'px'; pts.style.top = (y - 12) + 'px';
  L.append(pts);
  pts.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(-34px)', opacity: 0 }], { duration: 800, easing: 'ease-out' }).onfinish = () => pts.remove();
}

/* ---------------- lot ---------------- */
const live = new Set();

function spawn() {
  const kind = Math.floor(Math.random() * SPRITES.length);
  const color = COLORS[Math.floor(Math.random() * COLORS.length)];
  const el = document.createElement('div');
  el.className = 'bug';
  el.setAttribute('aria-hidden', 'true');
  const svg = bugSvg(kind, color);
  el.append(svg);
  getLayer().append(el);

  const W = document.documentElement.clientWidth, H = innerHeight;
  const fromLeft = Math.random() < 0.5;
  const speed = 70 + Math.random() * 60;            // px/s
  const baseY = scrollY + 100 + Math.random() * Math.max(60, H - 220); // pozycja na stronie, nie na ekranie
  const amp = 18 + Math.random() * 40, freq = 0.8 + Math.random() * 1.2;
  const start = performance.now();
  const bug = { el, dead: false };
  live.add(bug);

  let lastFrame = 0, frame = 0;
  const tick = (now) => {
    if (bug.dead) return;
    const t = (now - start) / 1000;
    const dx = t * speed;
    const x = fromLeft ? -50 + dx : W + 10 - dx;
    const y = baseY + Math.sin(t * freq * 2) * amp;
    el.style.transform = `translate(${x}px, ${y}px)`;
    if (now - lastFrame > 260) { frame ^= 1; svg._frames[0].style.display = frame ? 'none' : ''; svg._frames[1].style.display = frame ? '' : 'none'; lastFrame = now; }
    if (dx > W + 70) { live.delete(bug); el.remove(); return; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  el.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    if (bug.dead) return;
    bug.dead = true; live.delete(bug);
    const r = el.getBoundingClientRect();
    el.remove();
    explode(r.left + scrollX + r.width / 2, r.top + scrollY + r.height / 2, color);
    score++; store.set('ht-bugs', String(score)); renderHud(true);
    if (MILESTONES[score]) toast(MILESTONES[score]);
  });
  el.addEventListener('click', e => e.stopPropagation());
}

function busy() {
  const a = document.activeElement;
  return document.hidden || (a && a.matches('input, textarea, select')) || document.querySelector('dialog[open]');
}

export function initBugs() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (score > 0) renderHud(false);
  const maxLive = () => (innerWidth < 640 ? 1 : 2);
  const loop = () => {
    if (!busy() && live.size < maxLive()) spawn();
    setTimeout(loop, 7000 + Math.random() * 8000);
  };
  setTimeout(loop, 3500);
}
