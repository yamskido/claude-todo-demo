// Samples recent trades on Ink and writes the coin list the site ships with.
// Run: npm run tokens   (behind a proxy: NODE_USE_ENV_PROXY=1 npm run tokens)
import { writeFileSync } from 'node:fs';
import * as C from '../public/js/chain.js';

const DAYS = 14, WINDOWS = 48, SPAN = 150, KEEP = 320;
const now = await C.blockNumber(), count = new Map(), keys = new Map(), outside = new Map();
const jobs = Array.from({ length: WINDOWS }, (_, i) => now - SPAN - 5 - Math.floor((i * DAYS * 86400) / WINDOWS));

async function sample(block) {
  try {
    const r = await C.coinsInSwaps(await C.recentSwaps(block, block + SPAN));
    for (const [a, n] of r.coins) { const c = count.get(a) || [0, 0]; count.set(a, [c[0] + 1, c[1] + n]); }
    for (const [a, n] of r.outside) outside.set(a, (outside.get(a) || 0) + n);
    for (const k of r.keys) keys.set(Object.values(k).join(), k);
  } catch (e) { console.log('skipped window', block, e.message); }
}
for (let i = 0; i < jobs.length; i += 6) await Promise.all(jobs.slice(i, i + 6).map(sample));

const top = [...count].sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1]).slice(0, KEEP).map((x) => x[0]);
const coins = (await C.readCoins(top)).filter((c) => c && c.supply > 0n)
  .map((c) => ({ ...c, supply: String(c.supply), name: c.name.slice(0, 60), symbol: c.symbol.slice(0, 20), seen: count.get(c.address)[0], outside: +((outside.get(c.address) || 0) / count.get(c.address)[1]).toFixed(2) }));
const keep = new Set([C.ZERO, ...coins.map((c) => c.address)]);
const pools = [...keys.values()].filter((k) => keep.has(k.currency0) && keep.has(k.currency1));
writeFileSync(new URL('../public/data/coins.json', import.meta.url), JSON.stringify({ made: new Date().toISOString(), block: now, coins, pools }));
console.log(count.size, 'coins seen,', coins.length, 'kept,', pools.length, 'pools');
