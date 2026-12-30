// The counter: what a coin would really fetch, and how we grade it.
import * as C from './chain.js';

let book;
export const coinBook = () => (book ??= fetch('data/coins.json').then((r) => r.json()).then((d) => ({ ...d, coins: d.coins.map((c) => ({ ...c, supply: BigInt(c.supply) })) })));
export const wei = (usd, eth) => BigInt(Math.max(1, Math.round((usd / eth) * 1e9))) * 10n ** 9n;
export const toUsd = (w, eth) => (Number(w) / 1e18) * eth;
export const units = (n, dec) => Number(n) / 10 ** dec;
const big = (x) => BigInt(Math.max(0, Math.floor(x)));
const best = (rows, k) => rows.reduce((a, b) => (!a || b.out[k] > a.out[k] ? b : a), null);

/** Best dollars for each amount: sold for ETH, or into a dollar coin where that pays more. */
export async function worth(routes, coin, amounts, ethUsd) {
  const d = await coinBook(), dollars = new Set(d.coins.filter((c) => /^(usdc|usd₮0|usdg)$/i.test(c.symbol) && c.decimals === 6 && d.home4[c.address]).map((c) => c.address));
  const [a, b] = await Promise.all([C.quoteSells(routes, coin, amounts), C.quoteDollars(routes, coin, amounts, dollars)]);
  return amounts.map((_, k) => Math.max(...a.map((r) => toUsd(r.out[k], ethUsd)), ...b.map((r) => r.out[k]), 0));
}

let ethAt = 0, ethNow;
export async function eth() { if (!ethNow || Date.now() - ethAt > 30000) { ethNow = await C.ethPrice(); ethAt = Date.now(); } return ethNow; }

/** True when most of a coin's trades happen in pools we can't quote. Then we don't judge it. */
async function blindTo(coin, routes) {
  const d = await coinBook(), a = coin.address, c = d.coins.find((x) => x.address === a);
  if (!c) return false;
  const v4 = new Set(routes.flatMap((r) => (r.kind === 'v4' ? [r.keys[r.keys.length - 1]] : [])).map((k) => [k.currency0, k.currency1, k.fee, k.hooks].join()));
  const v3 = new Set(routes.filter((r) => r.kind === 'v3').map((r) => `${r.hops[r.hops.length - 3]}/${r.hops[r.hops.length - 2]}`));
  const missed = d.pools.filter((k) => (k.currency0 === a || k.currency1 === a) && !v4.has([k.currency0, k.currency1, k.fee, k.hooks].join())).reduce((t, k) => t + k.n, 0)
    + d.v3.filter((p) => (p.a === a || p.b === a) && !v3.has(`${p.a === a ? p.b : p.a}/${p.fee}`)).reduce((t, p) => t + p.n, 0);
  return (c.away + missed) / c.trades > 0.5;
}
/** Find where the coin trades and its price for a sale of about a dollar. */
export async function price(coin, opts = {}) {
  const [e, d, latest] = await Promise.all([eth(), coinBook(), opts.latest ?? C.blockNumber()]);
  const born = opts.quick ? null : await C.birthBlock(coin.address, latest).catch(() => null);
  const routes = await C.findRoutes(coin.address, e.fee, born, latest, d);
  const probe = [coin.supply / 1000000n, coin.supply / 1000n].map((x) => x || 1n);
  const live = (await C.quoteSells(routes, coin.address, probe)).filter((r) => r.out.some((x) => x > 0n));
  if (!live.length) return { eth: e.usd, latest, born, routes: [], spot: 0, blind: await blindTo(coin, []) };
  const k = live.some((r) => toUsd(r.out[0], e.usd) > 0.01) || !live.some((r) => r.out[1] > 0n) ? 0 : 1;
  const rough = toUsd(best(live, k).out[k], e.usd) / Number(probe[k]);
  const dollar = big(1 / rough) || 1n;
  const [fine] = await worth(live.map((r) => r.route), coin.address, [dollar], e.usd);
  const spot = Math.max(rough, fine / Number(dollar));
  return { eth: e.usd, latest, born, routes: live.map((r) => r.route), spot, blind: await blindTo(coin, live.map((r) => r.route)) };
}

/** What a buy would cost you, in plain words. `level` is ok, warn or stop. */
export const BAD_BUY = 0.15;
export function buyVerdict({ sold, kept, over }) {
  if (sold === false) return { level: 'stop', title: 'You couldn’t sell this', text: 'We bought it on a copy of Ink and couldn’t sell it back, so we stopped. No money moved.' };
  const pct = (x) => `${Math.round(x * 100)}%`, why = [];
  if (over >= BAD_BUY) why.push(`Your buy is too big for this pool. You’d get ${pct(over)} fewer coins than the current price suggests.`);
  if (sold == null) why.push('We couldn’t finish the sell-back test, so we don’t know if you could sell.');
  else if (1 - kept >= BAD_BUY) why.push(`Sold straight back, you’d lose ${pct(1 - kept)} of your money.`);
  return why.length ? { level: 'warn', title: 'This looks like a bad buy', text: why.join(' ') } : { level: 'ok', text: `Sold straight back, you’d keep about ${pct(Math.min(1, kept))}.` };
}
/** Buy the exact amount on a copy of Ink, sell it back, and see how far the buy pushes the price. */
export async function buyCheck(route, coin, spend, got) {
  const bit = spend / 100n || 1n;
  const [t, [small]] = await Promise.all([C.testSale(route, coin, spend).catch(() => null), C.quoteBuys([route], bit).catch(() => [])]);
  const fair = small?.out ? (Number(small.out) * Number(spend)) / Number(bit) : 0;
  return buyVerdict({ sold: t?.bought ? t.sold : null, kept: t?.sold ? Number(t.back) / Number(spend) : 0, over: fair ? Math.max(0, 1 - Number(got) / fair) : 0 });
}

async function launcher(coin, born) {
  const list = await C.rpc('eth_getBlockReceipts', [C.hex(born)]);
  const t = list?.find((r) => r.contractAddress?.toLowerCase() === coin.address || r.logs.some((l) => l.address.toLowerCase() === coin.address));
  if (!t) return null;
  const bal = C.dec('balanceOf', await C.rpc('eth_call', [{ to: coin.address, data: C.enc('balanceOf', [t.from]) }, 'latest'])) ?? 0n;
  return { address: t.from, share: Number((bal * 100000n) / coin.supply) / 1000 };
}

export function grade(r) {
  const rows = [], add = (name, got, of, says) => rows.push({ name, got, of, says });
  const pct = (x) => `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`;
  const kept = r.test.sold ? r.test.backUsd / r.test.inUsd : 0;
  add('Can it be sold?', r.test.sold ? 40 : 0, 40, r.test.sold ? 'Yes. Our test sale went through.' : r.test.bought ? 'No. We could buy it but not sell it.' : 'We couldn’t complete a test buy.');
  const drop = r.depth;
  add('Selling $1,000 of it', drop < 0.03 ? 25 : drop < 0.1 ? 18 : drop < 0.3 ? 9 : 0, 25, `You’d lose ${pct(drop)} to a thin market.`);
  add('In and out with $25', kept > 0.95 ? 10 : kept > 0.85 ? 6 : 0, 10, r.test.sold ? `${pct(Math.max(0, 1 - kept))} goes on fees and price.` : 'No sale to measure.');
  add('Age', r.days == null ? 0 : r.days > 90 ? 15 : r.days > 14 ? 10 : r.days > 2 ? 5 : 0, 15, r.days == null ? 'Unknown.' : r.days < 1 ? 'Made in the last day.' : `${Math.floor(r.days).toLocaleString('en')} days old.`);
  const held = r.launcher?.share ?? 0;
  add('Who’s in charge', (r.owner ? 4 : 10) - (held > 20 ? 4 : 0), 10, `${r.owner ? 'One wallet still has owner powers.' : 'No owner powers found.'}${r.launcher ? ` The launch wallet holds ${held < 0.01 ? 'none' : held.toFixed(2) + '%'}.` : ''}`);
  const total = rows.reduce((a, x) => a + x.got, 0);
  const letter = !r.test.sold ? 'F' : drop > 0.5 ? 'D' : total >= 85 ? 'A' : total >= 70 ? 'B' : total >= 55 ? 'C' : total >= 40 ? 'D' : 'F';
  return { rows, total, letter };
}

/** The full check. `hold` is {usd}, {coins} or {share}. */
export async function checkCoin(address, hold = { usd: 1000 }, say = () => {}) {
  address = address.toLowerCase();
  say('Reading the coin');
  const [coin] = await C.readCoins([address]);
  if (!coin || !coin.supply) return { none: 'coin', address };
  say('Looking for buyers');
  const p = await price(coin);
  if (!p.routes.length) return { none: 'pool', blind: p.blind, coin, address };
  const size = hold.coins ? big(hold.coins * 10 ** coin.decimals) : hold.share ? (coin.supply * big(hold.share * 100)) / 10000n : big(hold.usd / p.spot);
  const mine = size > coin.supply ? coin.supply : size || 1n, grand = big(1000 / p.spot) || 1n;
  say('Buying some, then selling it back');
  const rows = await C.quoteSells(p.routes, address, [mine, grand]);
  const top = best(rows, 0), inUsd = 25;
  const [value, test, ownerHex, made, launch] = await Promise.all([
    worth(p.routes, address, [mine, grand], p.eth),
    C.testSale(top.route, address, wei(inUsd, p.eth)),
    C.rpc('eth_call', [{ to: address, data: C.enc('owner') }, 'latest']).catch(() => null),
    p.born ? C.rpc('eth_getBlockByNumber', [C.hex(p.born), false]).catch(() => null) : null,
    p.born ? launcher(coin, p.born).catch(() => null) : null,
  ]);
  const owner = ownerHex && ownerHex.length === 66 && !/^0x0+$/.test(ownerHex) ? '0x' + ownerHex.slice(-40) : null;
  const paper = Number(mine) * p.spot, real = value[0];
  const r = {
    coin, address, amount: units(mine, coin.decimals), paper, real: test.sold ? real : 0, quote: real, spot: p.spot * 10 ** coin.decimals, route: top.route, routes: p.routes, eth: p.eth, block: p.latest, at: new Date(),
    test: { ...test, inUsd, backUsd: test.back ? toUsd(test.back, p.eth) : 0 }, owner: owner && owner !== '0x000000000000000000000000000000000000dead' ? owner : null, launcher: launch,
    days: made ? (Date.now() / 1000 - Number(made.timestamp)) / 86400 : null, cap: Number(coin.supply) * p.spot,
    depth: Math.max(0, 1 - value[1] / (Number(grand) * p.spot)),
  };
  r.keep = Math.min(1, r.real / r.paper || 0);
  r.blind = p.blind && (r.keep < 0.9 || !test.sold);
  r.stamp = r.blind ? 'Can’t say' : !test.sold ? (test.bought ? 'Can’t sell' : 'No deal') : r.keep > 0.9 ? 'Good as cash' : r.keep > 0.6 ? 'Takes a hit' : r.keep > 0.2 ? 'Mostly paper' : 'All paper';
  r.report = grade(r);
  if (r.blind) r.report.letter = '?';
  return r;
}

// ---------- wallets
export async function pockets(who, say = () => {}) {
  say('Turning out the pockets');
  const [d, e, latest] = await Promise.all([coinBook(), eth(), C.blockNumber()]);
  const res = await C.batch([['eth_getBalance', [who, 'latest']], ...d.coins.map((c) => C.call(c.address, C.enc('balanceOf', [who])))]);
  const ethUsd = toUsd(BigInt(res[0] || 0), e.usd);
  const has = d.coins.map((c, i) => ({ coin: c, bal: res[i + 1] ? C.dec('balanceOf', res[i + 1]) ?? 0n : 0n })).filter((x) => x.bal > 0n);
  const items = [];
  say(`Pricing ${has.length} coin${has.length === 1 ? '' : 's'}`);
  for (let i = 0; i < has.length; i += 5) items.push(...await Promise.all(has.slice(i, i + 5).map(async (x) => {
    if (x.coin.address === C.ADDR.weth) { const v = toUsd(x.bal, e.usd); return { ...x, paper: v, real: v }; }
    try {
      const p = await price(x.coin, { quick: true, latest });
      if (!p.routes.length) return { ...x, paper: null, real: null, blind: p.blind };
      return { ...x, paper: Number(x.bal) * p.spot, real: (await worth(p.routes, x.coin.address, [x.bal], e.usd))[0] };
    } catch { return { ...x, paper: null, real: null, busy: true }; }
  })));
  items.sort((a, b) => (b.real ?? -1) - (a.real ?? -1));
  const sum = (k) => ethUsd + items.reduce((a, x) => a + (x[k] || 0), 0);
  return { who, eth: ethUsd, items, paper: sum('paper'), real: sum('real'), checked: d.coins.length };
}

export async function story(who) {
  const latest = await C.blockNumber(), N = 36;
  const nonce = (b) => ['eth_getTransactionCount', [who, C.hex(b)]];
  const total = Number(await C.rpc(...nonce(latest)));
  if (!total) return { total: 0 };
  const first = await C.firstBlock(latest, nonce, (x) => BigInt(x) > 0n);
  if (first == null) return { total, partial: true };
  const at = Array.from({ length: N + 1 }, (_, i) => first + Math.floor(((latest - first) * i) / N));
  const r = await C.batch([...at.map(nonce), ...at.map((b) => ['eth_getBlockByNumber', [C.hex(b), false]]), ...at.map((b) => ['eth_getBalance', [who, C.hex(b)]])]);
  const n = r.slice(0, N + 1).map((x) => Number(x || 0)), t = r.slice(N + 1, 2 * N + 2).map((x) => Number(x?.timestamp || 0) * 1000), bal = r.slice(2 * N + 2).map((x) => Number(BigInt(x || 0)) / 1e18);
  const steps = n.slice(1).map((x, i) => x - n[i]);
  const busy = steps.indexOf(Math.max(...steps));
  let quiet = { len: 0, at: 0 }, run = 0;
  steps.forEach((s, i) => { run = s ? 0 : run + 1; if (run > quiet.len) quiet = { len: run, at: i - run + 1 }; });
  const rich = bal.indexOf(Math.max(...bal));
  return { total, first: t[0], steps, busy: { n: steps[busy], from: t[busy], to: t[busy + 1] }, quiet: quiet.len ? { from: t[quiet.at], to: t[quiet.at + quiet.len] } : null, rich: { eth: bal[rich], at: t[rich] }, now: bal[N] };
}
