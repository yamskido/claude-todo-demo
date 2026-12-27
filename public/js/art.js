// The living window. Every pool is a disc, every trade adds a ring.
import * as C from './chain.js';
const INK = ['#1433c4', '#ffffff', '#8ea2f5', '#0d1b6b', '#dfe6ff', '#5b75ea'], GOLD = '#ffc91f';
const seed = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822519) ^ Math.imul(h ^ (h >>> 13), 3266489917)) >>> 0) / 4294967296; };
export class Window {
  constructor(canvas) { this.c = canvas; this.pools = new Map(); this.trades = 0; this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(canvas); }
  add(logs) {
    for (const l of logs) { const v4 = l.topics[0] === C.TOPIC.v4, k = v4 ? l.topics[1] : l.address; const p = this.pools.get(k) || { k, n: 0, s: 0 }; p.n++; this.pools.set(k, p); this.trades++; }
    this.grow();
  }
  /** Ease every disc towards its new size, then rest until more trades land. */
  grow() {
    if (this.moving) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = () => {
      let busy = false;
      for (const p of this.pools.values()) { const d = p.n - p.s; if (calm || d < 0.02) p.s = p.n; else { p.s += Math.max(d * 0.07, 0.015); busy = true; } }
      this.draw(); this.moving = busy && this.c.isConnected;
      if (this.moving) requestAnimationFrame(step);
    };
    this.moving = true; requestAnimationFrame(step);
  }
  clear() { this.pools.clear(); this.trades = 0; this.draw(); }
  draw(w = this.c.clientWidth, h = this.c.clientHeight, scale = Math.min(2, devicePixelRatio || 1)) {
    if (!w || !h) return;
    this.c.width = w * scale; this.c.height = h * scale;
    const g = this.c.getContext('2d'); g.scale(scale, scale);
    g.fillStyle = '#0a1550'; g.fillRect(0, 0, w, h);
    const m = Math.min(w, h), list = [...this.pools.values()].sort((a, b) => b.n - a.n).slice(0, 160);
    for (const p of list) {
      const r = seed(p.k); r(); const x = (0.04 + r() * 0.92) * w, y = (0.04 + r() * 0.92) * h;
      const size = m * Math.min(0.34, 0.03 + 0.036 * Math.log2(1 + p.s)) * Math.min(1, p.s), rings = Math.min(9, 1 + Math.floor(Math.log2(1 + p.n)));
      const a = Math.floor(r() * 6), step = 1 + Math.floor(r() * 4), cut = r() > 0.55, turn = r() * 6.28;
      for (let i = 0; i < rings; i++) {
        const rad = size * (1 - i / rings);
        g.fillStyle = i === rings - 1 && a === 0 ? GOLD : INK[(a + i * step) % 6]; g.beginPath(); g.arc(x, y, rad, 0, 6.2832); g.fill();
        if (cut && i < rings - 1) { g.fillStyle = INK[(a + i * step + 3) % 6]; g.beginPath(); g.arc(x, y, rad, turn, turn + 3.1416); g.fill(); }
      }
    }
  }
}
export async function live(win, note, alive) {
  let at = await C.blockNumber() - 240;
  while (alive()) {
    try {
      const now = await C.blockNumber();
      if (now > at && !document.hidden) { const to = Math.min(now, at + 240); win.add(await C.recentSwaps(at + 1, to)); at = to < now ? now : to; note?.(win); }
    } catch { /* next round will retry */ }
    await new Promise((f) => setTimeout(f, 6000));
  }
}
/** Rebuild any past day: twelve seconds of trades from each hour. */
export async function pastDay(win, midnight, note, alive) {
  const head = await C.rpc('eth_getBlockByNumber', ['latest', false]), now = Number(head.timestamp), n = Number(head.number);
  win.clear();
  const at = Array.from({ length: 24 }, (_, i) => n - (now - (midnight / 1000 + i * 3600 + 1800))).filter((b) => b > 0 && b + 12 < n);
  for (let i = 0; i < at.length && alive(); i += 4) { (await Promise.all(at.slice(i, i + 4).map((b) => C.recentSwaps(b, b + 12).catch(() => [])))).forEach((l) => alive() && win.add(l)); note?.(win); }
}
