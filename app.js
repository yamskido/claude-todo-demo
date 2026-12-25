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

// Hero: the pen writes the word, then underlines it.
const strokes = [[$('ink'), 2600], [$('under'), 650]];
const placeNib = (path, at) => {
  const p = path.getPointAtLength(at);
  $('nib').setAttribute('transform', `translate(${p.x} ${p.y})`);
};
const lengths = strokes.map(([path]) => path.getTotalLength());
if (still) placeNib(strokes[1][0], lengths[1]);
else {
  strokes.forEach(([path], i) => { path.style.strokeDasharray = lengths[i] + 1; path.style.strokeDashoffset = lengths[i] + 1; path.style.opacity = 0; });
  placeNib(strokes[0][0], 0);
  let step = 0, start = null;
  const from = performance.now() + 850;
  const write = (now) => {
    if (now < from) return requestAnimationFrame(write);
    start ??= now;
    const [path, time] = strokes[step];
    const t = Math.min((now - start) / time, 1);
    const at = lengths[step] * (t < .5 ? 2 * t * t : 1 - ((2 - 2 * t) ** 2) / 2);
    path.style.opacity = 1;
    path.style.strokeDashoffset = lengths[step] + 1 - at;
    placeNib(path, at);
    if (t === 1) { step++; start = null; }
    if (step < strokes.length) requestAnimationFrame(write);
  };
  requestAnimationFrame(write);
}

// Shared state: the vow form also drives the money section.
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

let signed = false;
$('maker').addEventListener('submit', (event) => {
  event.preventDefault();
  signed = !signed;
  $('fields').disabled = signed;
  $('deed').classList.toggle('signed', signed);
  $('sign').textContent = signed ? 'Start a new preview' : 'Sign the vow';
  if (signed && $('deed').getBoundingClientRect().bottom > innerHeight - 90) $('deed').scrollIntoView({ block: 'center' });
  $('state').textContent = signed ? 'Signed and locked. The form is closed, and a real vow would stay that way.' : 'Not signed yet. You can still change it.';
});

// Money: ribbons sized by the share, with fees running along them.
const flow = $('flow');
const ribbons = [shape('path', { fill: '#fff', opacity: .3 }, flow), shape('path', { fill: '#111a3b', opacity: .45 }, flow)];
const dots = Array.from({ length: 34 }, (_, i) => ({ node: shape('circle', { r: 4, fill: '#fff' }, flow), t: i / 34, lane: (i * .618) % 1 }));
const gate = shape('g', {}, flow);
shape('circle', { r: 38, fill: '#111a3b' }, gate);
const mark = shape('g', { transform: 'scale(.46) translate(-50 -53)' }, gate);
shape('path', { fill: '#fff', d: 'M8 12H34L47 47V90C28 71 14 43 8 12Z' }, mark);
shape('path', { fill: '#8391ff', d: 'M92 12H66L53 47V90C72 71 86 43 92 12Z' }, mark);
const H = 250, BAND = 84, TOP = H / 2 - BAND / 2;
const ease = (t) => t * t * (3 - 2 * t);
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

// Dock: the lit pane slides to the section in view.
const links = [...$('dock').querySelectorAll('a')];
const light = (id) => {
  const link = links.find((a) => a.hash === `#${id}`);
  if (!link) return;
  links.forEach((a) => a.removeAttribute('aria-current'));
  link.setAttribute('aria-current', 'true');
  $('pill').style.width = `${link.offsetWidth}px`;
  $('pill').style.transform = `translateX(${link.offsetLeft}px)`;
};
let here = 'home';
const spy = new IntersectionObserver((entries) => {
  entries.forEach((entry) => { if (entry.isIntersecting) light(here = entry.target.id); });
}, { rootMargin: '-45% 0px -54% 0px' });
links.forEach((a) => spy.observe(document.querySelector(a.hash)));
const dockSize = new ResizeObserver(() => light(here));
dockSize.observe($('dock'));
}
