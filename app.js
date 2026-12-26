{
const $ = (id) => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const NS = 'http://www.w3.org/2000/svg';
const shape = (tag, attrs, parent) => {
  const node = document.createElementNS(NS, tag);
  for (const key in attrs) node.setAttribute(key, attrs[key]);
  parent.append(node);
  return node;
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ease = (t) => t * t * (3 - 2 * t);
// Runs fn(progress 0 to 1) over time; resolves when done.
const tween = (time, fn) => new Promise((done) => {
  const start = performance.now();
  const frame = (now) => {
    const t = clamp((now - start) / time, 0, 1);
    fn(t);
    if (t < 1) requestAnimationFrame(frame); else done();
  };
  requestAnimationFrame(frame);
});
const replay = (node, name) => { node.classList.remove(name); void node.getBoundingClientRect(); node.classList.add(name); };

// The logo motion used everywhere: gap 1 is apart, gap 0 is locked.
const part = (a, b, gap, reach = 34, turn = 28) => {
  a.setAttribute('transform', `translate(${-gap * reach} ${-gap * reach * .55}) rotate(${-gap * turn} 39 35)`);
  b.setAttribute('transform', `translate(${gap * reach} ${gap * reach * .55}) rotate(${-gap * turn} 61 65)`);
};
const snap = (t) => 1 - (1 - t) ** 3 * (1 - 1.9 * t);

// Headings rise word by word.
document.querySelectorAll('h1').forEach((h1) => {
  const words = h1.textContent.split(' ');
  h1.replaceChildren(...words.flatMap((word, i) => {
    const mask = document.createElement('span'), inner = document.createElement('span');
    mask.className = 'w';
    inner.style.setProperty('--i', i);
    inner.textContent = word;
    mask.append(inner);
    return i ? [' ', mask] : [mask];
  }));
});

// Hero: the halves lock, then fees run along the S from coin to cause.
const emblem = $('emblem');
let locking = false;
const lockHero = async () => {
  if (locking || still) return;
  locking = true;
  emblem.classList.remove('flowing');
  part($('ea'), $('eb'), 1);
  await tween(1050, (t) => part($('ea'), $('eb'), 1 - snap(t)));
  replay(emblem, 'pop');
  emblem.classList.add('flowing');
  locking = false;
};
emblem.addEventListener('click', lockHero);
if (still) emblem.classList.add('flowing');

// Home: a winding line that fills as you scroll past each step.
const river = $('river'), bed = river.querySelector('.bed'), water = river.querySelector('.water'), tip = river.querySelector('.tip');
let riverLength = 0;
const fillRiver = () => {
  if (!riverLength) return;
  const box = river.getBoundingClientRect();
  const done = still ? 1 : clamp((innerHeight * .62 - box.top) / box.height, 0, 1);
  water.style.strokeDasharray = `${riverLength * done} ${riverLength + 20}`;
  const p = bed.getPointAtLength(riverLength * done);
  tip.setAttribute('transform', `translate(${p.x} ${p.y})`);
};
const drawRiver = () => {
  const w = river.clientWidth, h = river.clientHeight;
  if (!w) return;
  const wide = innerWidth > 832;
  const step = h / 4, left = wide ? w * .2 : 14, right = wide ? w * .8 : 46;
  const xs = [0, 1, 2, 3].map((i) => (i % 2 ? right : left));
  let d = `M${(left + right) / 2} 0`, x = (left + right) / 2;
  xs.forEach((bend, i) => {
    const next = (left + right) / 2;
    d += `C${x} ${step * (i + .25)} ${bend} ${step * (i + .2)} ${bend} ${step * (i + .5)}S${next} ${step * (i + .75)} ${next} ${step * (i + 1)}`;
    x = next;
  });
  bed.setAttribute('d', d);
  water.setAttribute('d', d);
  riverLength = bed.getTotalLength();
  fillRiver();
};
const riverSize = new ResizeObserver(drawRiver);
riverSize.observe(river);
addEventListener('scroll', fillRiver, { passive: true });

// Shared state: the promise form also drives the money section.
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const share = () => Number(document.querySelector('[name=share]:checked').value) / 100;
let shown = share();
const update = () => {
  $('dshare').textContent = `${share() * 100}%`;
  const tick = $('tick').value.trim().toUpperCase();
  $('dcoin').textContent = ($('coin').value.trim() || 'Your coin') + (tick ? ` (${tick})` : '');
  $('dcause').textContent = $('cause').value;
  const volume = Number($('volume').value), fees = volume * .01;
  $('volOut').textContent = usd.format(volume);
  $('toCause').textContent = usd.format(fees * share());
  $('toYou').textContent = usd.format(fees * (1 - share()));
  $('causeName').textContent = `to ${$('cause').value}`;
};

// Sealing: the halves close as the button is held. Letting go early lets them drift apart.
let sealed = false, held = 0, holding = false, holdLast = 0, holdRun = false;
const drawHold = () => {
  part($('sa'), $('sb'), 1 - ease(held), 17, 10);
  $('sign').style.setProperty('--p', sealed ? 0 : held);
};
const setSealed = (value) => {
  sealed = value;
  held = value ? 1 : 0;
  holding = false;
  drawHold();
  $('fields').disabled = value;
  $('deed').classList.toggle('sealed', value);
  $('sign').querySelector('span').textContent = value ? 'Start a new preview' : 'Hold to seal';
  $('state').textContent = value ? 'Sealed. The form is closed, and a real promise would stay that way.' : 'Not sealed yet. Hold the button until the two halves lock.';
  if (value) replay($('deed'), 'pop');
};
const holdFrame = (now) => {
  const dt = Math.min(now - holdLast, 50);
  holdLast = now;
  held = clamp(held + (holding ? dt / 1100 : -dt / 450), 0, 1);
  drawHold();
  if (held === 1) { holdRun = false; skipClick = true; return setSealed(true); }
  if (holding || held > 0) requestAnimationFrame(holdFrame); else holdRun = false;
};
let skipClick = false;
$('sign').addEventListener('pointerdown', (event) => {
  skipClick = false;
  if (sealed || event.button) return;
  $('sign').setPointerCapture(event.pointerId);
  holding = true;
  if (!holdRun) { holdRun = true; holdLast = performance.now(); requestAnimationFrame(holdFrame); }
});
['pointerup', 'pointercancel'].forEach((name) => $('sign').addEventListener(name, () => { holding = false; }));
$('sign').addEventListener('contextmenu', (event) => event.preventDefault());
$('sign').addEventListener('click', (event) => {
  if (skipClick) { skipClick = false; return; }
  if (sealed) setSealed(false);
  // detail 0 means a keyboard or a screen reader, where holding is not practical.
  else if (event.detail === 0) setSealed(true);
});
$('maker').addEventListener('submit', (event) => event.preventDefault());
drawHold();

// Money: ribbons sized by the share, with fees running along them.
const flow = $('flow');
const ribbons = [shape('path', { fill: '#fff', opacity: .3 }, flow), shape('path', { fill: '#111a3b', opacity: .45 }, flow)];
const dots = Array.from({ length: 34 }, (_, i) => ({ node: shape('circle', { r: 4, fill: '#fff' }, flow), t: i / 34, lane: (i * .618) % 1 }));
const gate = shape('g', {}, flow);
shape('circle', { r: 38, fill: '#111a3b' }, gate);
const mark = shape('g', { transform: 'scale(.46) translate(-50 -50)' }, gate);
shape('path', { fill: '#fff', d: 'M88.2 6.2H39.2A29 29 0 0 0 39.2 64.2C39.2 48.2 57.2 48.2 57.2 32.2C72.2 29.2 84.2 21.2 88.2 6.2Z' }, mark);
shape('path', { fill: '#8391ff', d: 'M11.8 93.8H60.8A29 29 0 0 0 60.8 35.8C60.8 51.8 42.8 51.8 42.8 67.8C27.8 70.8 15.8 78.8 11.8 93.8Z' }, mark);
const H = 250, BAND = 84, TOP = H / 2 - BAND / 2;
let width = 0;
// Vertical position of a lane (0 to 1) at a given x: together before the gate, apart after it.
const yAt = (x, lane) => {
  const split = ease(Math.max(0, Math.min(1, (x - width / 2) / (width * .42))));
  return TOP + lane * BAND + (lane <= shown ? -1 : 1) * split * 68;
};
const ribbon = (a, b, side) => {
  if (b - a < .005) return '';
  const upper = [], lower = [];
  for (let i = 0; i <= 40; i++) {
    const x = width * i / 40;
    const split = ease(Math.max(0, Math.min(1, (x - width / 2) / (width * .42)))) * 68 * side;
    upper.push(`${x} ${TOP + a * BAND + split}`);
    lower.unshift(`${x} ${TOP + b * BAND + split}`);
  }
  return `M${upper.join('L')}L${lower.join('L')}Z`;
};
const draw = () => {
  ribbons[0].setAttribute('d', ribbon(0, shown, -1));
  ribbons[1].setAttribute('d', ribbon(shown, 1, 1));
  gate.setAttribute('transform', `translate(${width / 2} ${H / 2})`);
  dots.forEach((dot) => {
    const x = dot.t * width;
    dot.node.setAttribute('cx', x);
    dot.node.setAttribute('cy', yAt(x, .06 + dot.lane * .88));
  });
};
let running = false, last = 0;
const tick = (now) => {
  if (!running) return;
  const dt = Math.min(now - last, 50);
  last = now;
  shown += (share() - shown) * Math.min(1, dt / 160);
  dots.forEach((dot) => { dot.t = (dot.t + dt / 6500) % 1; });
  draw();
  requestAnimationFrame(tick);
};
const sizer = new ResizeObserver(() => { width = flow.clientWidth; draw(); });
sizer.observe(flow);
const flowWatch = new IntersectionObserver(([entry]) => {
  if (still) return;
  const next = entry.isIntersecting;
  if (next && !running) { running = true; last = performance.now(); requestAnimationFrame(tick); }
  running = next;
});
flowWatch.observe(flow);
const changed = () => { update(); if (!running) { shown = share(); draw(); } };
$('maker').addEventListener('input', changed);
$('volume').addEventListener('input', changed);
changed();

// Proof sample. The four payments add up to the 1 ETH in the text.
$('bars').innerHTML = [['Dec 22', .42], ['Dec 23', .31], ['Dec 24', .18], ['Dec 25', .09]]
  .map(([day, amount]) => `<div><span>${day}</span><i style="width:${amount / .42 * 100}%"></i><span>${amount.toFixed(2)} ETH</span></div>`).join('');
const barWatch = new IntersectionObserver(([entry]) => {
  if (entry.isIntersecting) { $('result').classList.add('go'); barWatch.disconnect(); }
}, { threshold: .3 });
barWatch.observe($('result'));

// Liquid dock: springs drive the swell in the glass, the drop inside it, and a small swell under the pointer.
const dock = $('dock'), items = $('items'), more = $('more'), sheet = $('sheet');
const cells = [...items.children];
const spring = (pull, drag) => ({ at: 0, to: 0, speed: 0, step(dt) {
  this.speed += ((this.to - this.at) * pull - this.speed * drag) * dt;
  this.at += this.speed * dt;
  return Math.abs(this.speed) > .5 || Math.abs(this.to - this.at) > .05;
} });
const swell = spring(170, 17), rise = spring(240, 11), hover = spring(200, 24), hoverAt = spring(300, 34);
rise.at = rise.to = 19;
const EDGE = 26, FOOT = 92, ROUND = 31;
const outline = () => {
  const w = dock.clientWidth, slosh = clamp(swell.speed / 90, -9, 9);
  const high = rise.at * (1 - Math.min(Math.abs(swell.speed) / 2600, .5)), spread = 30 + Math.min(Math.abs(swell.speed) / 45, 18);
  const points = [];
  for (let i = 0; i <= 90; i++) {
    const x = .5 + (w - 1) * i / 90, end = Math.min(x, w - x);
    const cap = end < ROUND ? ROUND - Math.sqrt(ROUND ** 2 - (ROUND - end) ** 2) : 0;
    const far = (x - swell.at) / spread, bump = Math.exp(-(far ** 2)), near = (x - hoverAt.at) / 26;
    points.push(`${x.toFixed(1)} ${(EDGE + cap - high * bump + slosh * far * bump - hover.at * Math.exp(-(near ** 2))).toFixed(1)}`);
  }
  const low = FOOT - ROUND;
  const d = `M${points.join('L')}L${w - .5} ${low}A${ROUND - .5} ${ROUND - .5} 0 0 1 ${w - ROUND} ${FOOT - .5}H${ROUND}A${ROUND - .5} ${ROUND - .5} 0 0 1 .5 ${low}Z`;
  $('rim').setAttribute('d', d);
  $('pane').style.clipPath = `path('${d}')`;
  const squash = Math.min(Math.abs(swell.speed) / 2600, .35);
  $('drop').style.transform = `translate(${swell.at}px,${(19 - rise.at) * .6}px) scale(${1 + squash},${1 - squash * .7})`;
};
let flowing = false, dockLast = 0;
const flowDock = (now) => {
  let left = Math.min(now - dockLast, 40) / 1000, moving = false;
  dockLast = now;
  while (left > 0) {
    const dt = Math.min(left, .008);
    left -= dt;
    moving = [swell, rise, hover, hoverAt].map((s) => s.step(dt)).some(Boolean);
  }
  outline();
  if (moving) requestAnimationFrame(flowDock); else flowing = false;
};
const stir = () => {
  if (still) { [swell, rise, hover, hoverAt].forEach((s) => { s.at = s.to; s.speed = 0; }); return outline(); }
  if (!flowing) { flowing = true; dockLast = performance.now(); requestAnimationFrame(flowDock); }
};
const middle = (cell) => items.offsetLeft + cell.offsetLeft + cell.offsetWidth / 2;
const litCell = (cell) => cells.forEach((c) => c.toggleAttribute('data-lit', c === cell));
let scrolled = 0;
addEventListener('scroll', () => { rise.speed += clamp((scrollY - scrolled) * 2.2, -60, 60); scrolled = scrollY; stir(); }, { passive: true });

// Pages: one per #name.
const views = [...document.querySelectorAll('.view')];
const names = { home: 'Solenn', promise: 'Seal a promise', money: 'Where the money goes', proof: 'Check an address', causes: 'Causes', token: 'Token: launching soon', guide: 'How Solenn works' };
const closeSheet = () => { sheet.hidden = true; more.setAttribute('aria-expanded', 'false'); };
const toggleSheet = () => { sheet.hidden = !sheet.hidden; more.setAttribute('aria-expanded', String(!sheet.hidden)); };
let here = null, busy = false;
const homeCell = () => cells.find((cell) => cell.hash === `#${here}`) || more;
const light = () => {
  litCell(homeCell());
  document.querySelectorAll('#dock a, .end a').forEach((a) => {
    if (a.hash === `#${here}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  swell.to = middle(homeCell());
  stir();
};
const wanted = () => {
  const name = location.hash.slice(1);
  if (Object.hasOwn(names, name)) return name;
  return new URLSearchParams(location.search).has('address') ? 'proof' : 'home';
};
const show = (name, focus) => {
  const view = views.find((v) => v.dataset.view === name);
  views.forEach((v) => v.classList.toggle('on', v === view));
  document.documentElement.dataset.tone = view.dataset.tone;
  document.title = name === 'home' ? names.home : `${names[name]} | Solenn`;
  scrollTo(0, 0);
  if (focus) {
    const title = view.querySelector('h1');
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }
  if (name === 'home') lockHero();
};
const cutBox = $('cut'), sheets = [...cutBox.querySelectorAll('svg:first-child path')], cutMark = cutBox.querySelector('.cutmark');
// One edge of the ink. Its two ends move at different times, which bends it into an S.
const wave = (t, lag) => {
  const a = 100 - 100 * ease(clamp((t - lag) / .62, 0, 1)), b = 100 - 100 * ease(clamp((t - lag - .2) / .62, 0, 1));
  return [a, b, (b - a) * .75];
};
const pour = async () => {
  await tween(480, (t) => {
    sheets.forEach((path, i) => {
      const [a, b, k] = wave(t, i * .18);
      path.setAttribute('d', `M0 ${a}C40 ${a - k} 60 ${b + k} 100 ${b}V100H0Z`);
    });
    cutMark.style.opacity = clamp(t * 3 - 1.6, 0, 1);
    part(...cutMark.children, 1 - ease(t), 30);
  });
};
const drain = () => tween(480, (t) => {
  sheets.forEach((path, i) => {
    const [a, b, k] = wave(t, (1 - i) * .18);
    path.setAttribute('d', `M0 0V${a}C40 ${a - k} 60 ${b + k} 100 ${b}V0Z`);
  });
  cutMark.style.opacity = clamp(1 - t * 3.5, 0, 1);
});
const go = async () => {
  closeSheet();
  if (busy) return;
  if (wanted() === here) return light();
  here = wanted();
  light();
  if (still) return show(here, true);
  busy = true;
  cutBox.style.visibility = 'visible';
  await pour();
  // Someone may have tapped again while the ink was rising.
  here = wanted();
  light();
  show(here, true);
  await drain();
  cutBox.style.visibility = 'hidden';
  busy = false;
  go();
};
history.scrollRestoration = 'manual';
addEventListener('hashchange', go);
here = wanted();
show(here, false);

// Tap an item, or drag the drop along the glass and let go.
let press = null, dragged = false;
const closest = (x) => cells.reduce((best, cell) => (Math.abs(middle(cell) - x) < Math.abs(middle(best) - x) ? cell : best));
const inDock = (event) => event.clientX - dock.getBoundingClientRect().left;
items.addEventListener('dragstart', (event) => event.preventDefault());
items.addEventListener('pointerdown', (event) => { press = inDock(event); dragged = false; });
items.addEventListener('pointermove', (event) => {
  const x = inDock(event);
  if (press === null) {
    if (event.pointerType === 'mouse') { if (!hover.to) hoverAt.at = x; hoverAt.to = x; hover.to = 6; stir(); }
    return;
  }
  if (!dragged && Math.abs(x - press) < 8) return;
  if (!dragged) { dragged = true; closeSheet(); hover.to = 0; items.setPointerCapture(event.pointerId); }
  swell.to = clamp(x, middle(cells[0]), middle(more));
  litCell(closest(x));
  stir();
});
const letGo = (event) => {
  if (press === null) return;
  press = null;
  if (!dragged) return;
  const cell = closest(inDock(event));
  if (event.type === 'pointercancel') return light();
  if (cell === more) { light(); if (sheet.hidden) toggleSheet(); } else if (cell.hash === `#${here}`) light(); else location.hash = cell.hash;
};
items.addEventListener('pointerup', letGo);
items.addEventListener('pointercancel', letGo);
items.addEventListener('pointerleave', () => { hover.to = 0; stir(); });
items.addEventListener('click', (event) => {
  if (dragged) { dragged = false; event.preventDefault(); event.stopPropagation(); return; }
  if (event.target.closest('#more')) toggleSheet();
}, true);
document.addEventListener('click', (event) => { if (!dock.contains(event.target)) closeSheet(); });
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !sheet.hidden) { closeSheet(); more.focus(); } });
sheet.addEventListener('click', closeSheet);
const dockSize = new ResizeObserver(() => { swell.at = middle(homeCell()); light(); outline(); });
dockSize.observe(dock);
}
