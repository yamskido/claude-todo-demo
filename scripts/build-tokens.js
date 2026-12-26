// Samples recent trades on Ink, then works out the best path from ETH to every coin.
// Run: npm run tokens   (behind a proxy: NODE_USE_ENV_PROXY=1 npm run tokens)
import { writeFileSync } from 'node:fs';
import * as C from '../public/js/chain.js';

const DAYS = 14, WINDOWS = 48, SPAN = 150, KEEP = 320, STEPS = 4, SIZE = 10n ** 18n; // judged on a whole ETH, so thin links lose
const now = await C.blockNumber(), count = new Map(), keys = new Map(), v3 = new Map(), away = new Map();
const bump = (m, id, item) => { const x = m.get(id); if (x) x.n += item.n; else m.set(id, { ...item }); };
const jobs = Array.from({ length: WINDOWS }, (_, i) => now - SPAN - 5 - Math.floor((i * DAYS * 86400) / WINDOWS));

async function sample(block) {
  try {
    const r = await C.coinsInSwaps(await C.recentSwaps(block, block + SPAN));
    for (const [a, n] of r.coins) { const c = count.get(a) || [0, 0]; count.set(a, [c[0] + 1, c[1] + n]); }
    for (const [a, n] of r.outside) away.set(a, (away.get(a) || 0) + n);
    for (const k of r.keys) bump(keys, [k.currency0, k.currency1, k.fee, k.tickSpacing, k.hooks].join(), k);
    for (const p of r.v3) bump(v3, [p.a, p.b, p.fee].join(), p);
  } catch (e) { console.log('skipped window', block, e.message); }
}
for (let i = 0; i < jobs.length; i += 6) await Promise.all(jobs.slice(i, i + 6).map(sample));

console.log('sampled', Math.round(performance.now() / 1000) + 's');
const top = [...count].sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1]).slice(0, KEEP).map((x) => x[0]);
const coins = (await C.readCoins(top)).filter((c) => c && c.supply > 0n)
  .map((c) => ({ ...c, supply: String(c.supply), name: c.name.slice(0, 60), symbol: c.symbol.slice(0, 20), seen: count.get(c.address)[0], trades: count.get(c.address)[1], away: away.get(c.address) || 0 }));
const keep = new Set([C.ZERO, ...coins.map((c) => c.address)]);
const pools = [...keys.values()].filter((k) => keep.has(k.currency0) && keep.has(k.currency1));
const flat = [...v3.values()].filter((p) => keep.has(p.a) && keep.has(p.b));

/** Spread out from ETH one step at a time, keeping the three paths that buy the most of each coin. */
async function paths(start, edges, grow, route) {
  const best = new Map([[start, [{ path: grow(null), out: SIZE, via: [start] }]]]), tried = new Set();
  for (let step = 0; step < STEPS; step++) {
    const next = [];
    for (const e of edges) for (const [from, to] of [[e.x, e.y], [e.y, e.x]]) for (const b of best.get(from) || []) {
      const path = grow(b.path, e.pool, to), id = JSON.stringify(path);
      if (to === start || b.via.includes(to) || tried.has(id)) continue;
      tried.add(id); next.push({ to, path, via: [...b.via, to] });
    }
    const q = await C.quoteBuys(next.map((n) => route(n.path)), SIZE);
    console.log(next.length, 'paths tried at step', step + 1, Math.round(performance.now() / 1000) + 's');
    next.forEach((n, i) => { if (q[i].out > 0n) best.set(n.to, [...(best.get(n.to) || []), { ...n, out: q[i].out }].sort((a, b) => (b.out > a.out ? 1 : -1)).slice(0, 3)); });
  }
  best.delete(start);
  return best;
}
const dollars = coins.filter((c) => /^(usd|kbtc)/i.test(c.symbol)).slice(0, 5).map((c) => c.address), anchors = [C.ZERO, ...dollars];
// Only currencies that other coins are paired with are worth a path.
const uses = new Map(), use = (a) => uses.set(a, (uses.get(a) || 0) + 1);
pools.forEach((k) => { use(k.currency0); use(k.currency1); }); flat.forEach((p) => { use(p.a); use(p.b); });
[...anchors, C.ADDR.weth].forEach((a) => uses.set(a, 9));
const hub = (e) => uses.get(e.x) > 1 && uses.get(e.y) > 1;
const slim = ({ n, ...k }) => k;
const four = new Map(pools.map((k) => [Object.values(slim(k)).join(), slim(k)]));
anchors.forEach((a, i) => anchors.slice(i + 1).forEach((b) => C.TIERS.forEach((t) => { const k = C.plainKey(a, b, t); four.set(Object.values(k).join(), k); })));
const three = new Map(flat.map((p) => [[p.a, p.b, p.fee].join(), { a: p.a, b: p.b, fee: p.fee }]));
const [h4, h3] = await Promise.all([
  paths(C.ZERO, [...four.values()].map((k) => ({ x: k.currency0, y: k.currency1, pool: k })).filter(hub), (p, k) => (p ? [...p, k] : []), (keys) => ({ kind: 'v4', keys })),
  paths(C.ADDR.weth, [...three.values()].map((p) => ({ x: p.a, y: p.b, pool: p })).filter(hub), (p, k, to) => (p ? [...p, k.fee, to] : [C.ADDR.weth]), (hops) => ({ kind: 'v3', hops })),
]);
const out = (m) => Object.fromEntries([...m].map(([a, l]) => [a, l.map((x) => x.path)]));
writeFileSync(new URL('../public/data/coins.json', import.meta.url), JSON.stringify({ made: new Date().toISOString(), block: now, coins, pools, v3: flat, home4: out(h4), home3: out(h3) }));
console.log(`${count.size} coins seen, ${coins.length} kept, ${pools.length} V4 pools, ${flat.length} V3 pools. Paths to ${h4.size} hubs through V4 and ${h3.size} through V3.`);
