// Everything that talks to Ink. No keys, no server: public RPC only.
import { encodeFunctionData, decodeFunctionResult, encodeAbiParameters, decodeAbiParameters, encodePacked, parseAbi, isAddress } from '../vendor/viem.js';

export const CHAIN_ID = 57073;
export const EXPLORER = 'https://explorer.inkonchain.com';
const RPCS = ['https://rpc-gel.inkonchain.com', 'https://rpc-qnd.inkonchain.com'];

export const ADDR = {
  weth: '0x4200000000000000000000000000000000000006',
  usd: '0x0200c29006150606b650577bbe7b6248f58470c1', // USDT0
  v3Factory: '0x640887a9ba3a9c53ed27d0f7e8246a4f933f3424',
  v3Quoter: '0x96b572d2d880cf2fa2563651bd23ade6f5516652',
  v3Router: '0x177778f19e89dd1012bdbe603f144088a95c4b53',
  v2Factory: '0xfe57a6ba1951f69ae2ed4abe23e0f095df500c04',
  v4Manager: '0x360e68faccca8ca495c1b759fd9eee466db9fb32',
  v4Quoter: '0x8928074ca1b241d8ec02815881c1af11e8bc5219',
  v4Positions: '0x1b35d13a2e2528f192637f14b05f0dc0e7deb566',
  universal: '0x112908dac86e20e7241b0927479ea3bf935d1fa0',
  permit2: '0x000000000022d473030f116ddee9f6b43ac78ba3',
};
export const ZERO = '0x0000000000000000000000000000000000000000';
export const TOPIC = {
  v3: '0xc42079f94a6350d7e6235f29174924f928cc2ac818eb64fed8004e115fbcca67',
  v2: '0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822',
  v4: '0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f',
  v4Init: '0xdd466e674ea557f56295e2d0218a125ea4b4f0f6f3307b95f85e6110838d6438',
};

export const abi = parseAbi([
  'function name() view returns (string)', 'function symbol() view returns (string)',
  'function decimals() view returns (uint8)', 'function factory() view returns (address)', 'function fee() view returns (uint24)', 'function totalSupply() view returns (uint256)',
  'function balanceOf(address) view returns (uint256)', 'function owner() view returns (address)',
  'function allowance(address,address) view returns (uint256)',
  'function approve(address,uint256) returns (bool)', 'function transfer(address,uint256) returns (bool)',
  'function deposit() payable', 'function token0() view returns (address)', 'function token1() view returns (address)',
  'function getPool(address,address,uint24) view returns (address)',
  'function getPair(address,address) view returns (address)',
  'function getReserves() view returns (uint112,uint112,uint32)',
  'function swap(uint256,uint256,address,bytes)',
  'function quoteExactInput(bytes,uint256) returns (uint256,uint160[],uint32[],uint256)',
  'function exactInput((bytes path,address recipient,uint256 amountIn,uint256 amountOutMinimum)) payable returns (uint256)',
  'function unwrapWETH9(uint256,address) payable',
  'function multicall(uint256,bytes[]) payable returns (bytes[])',
  'function execute(bytes,bytes[],uint256) payable',
  'function poolKeys(bytes25) view returns (address,address,uint24,int24,address)',
]);
export const permitAbi = parseAbi(['function approve(address,address,uint160,uint48)']);
const v4Abi = parseAbi(['struct H { address intermediateCurrency; uint24 fee; int24 tickSpacing; address hooks; bytes hookData; }',
  'struct P { address exactCurrency; H[] path; uint128 exactAmount; }',
  'function quoteExactInput(P) returns (uint256,uint256)']);

export const enc = (functionName, args = [], a = abi) => encodeFunctionData({ abi: a, functionName, args });
export const dec = (functionName, data, a = abi) => { try { return decodeFunctionResult({ abi: a, functionName, data }); } catch { return null; } };
export const lower = (a) => a.toLowerCase();
export const isAddr = (a) => isAddress(a, { strict: false });

let rpcAt = 0, id = 1;
async function post(body) {
  let last;
  for (let i = 0; i < RPCS.length * 2; i++) {
    try {
      const r = await fetch(RPCS[rpcAt], { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
      const j = await r.json().catch(() => null);
      if (j && r.status !== 429) return j;
      last = new Error('Ink answered ' + r.status);
    } catch (e) { last = e; }
    rpcAt = (rpcAt + 1) % RPCS.length;
    await new Promise((f) => setTimeout(f, 250 * (i + 1)));
  }
  throw new Error('Could not reach Ink. ' + (last?.message || ''));
}
export async function rpc(method, params = []) {
  let j;
  for (let turn = 0; turn < 4; turn++) {
    if (turn) await new Promise((f) => setTimeout(f, 400 * 2 ** turn));
    j = await post({ jsonrpc: '2.0', id: id++, method, params });
    if (isAnswer(j)) break;
  }
  if (j.error) throw new Error(j.error.message);
  return j.result;
}
/** A contract saying no is an answer. A busy server is not, so those get asked again. */
export const isAnswer = (x) => !!x && (!x.error || x.error.code === 3 || /revert|evm error|out of gas|opcode/i.test(x.error.message || ''));
async function askAll(part) {
  const out = Array(part.length).fill(null);
  let left = part.map((_, k) => k), why = '';
  for (let turn = 0; left.length && turn < 6; turn++) {
    if (turn) await new Promise((f) => setTimeout(f, 300 * 2 ** turn * (0.7 + Math.random() * 0.6)));
    const j = await post(left.map((k) => ({ jsonrpc: '2.0', id: k, method: part[k][0], params: part[k][1] })));
    if (!Array.isArray(j)) { why = j.error?.message || 'no reply'; continue; }
    const got = new Map(j.map((x) => [x.id, x]));
    left = left.filter((k) => { const x = got.get(k); if (!isAnswer(x)) { why = x?.error?.message || 'no reply'; return true; } out[k] = x.result ?? null; return false; });
  }
  if (left.length) throw new Error('Ink is busy right now. Try again in a moment. (' + why + ')');
  return out;
}
/** Many requests in one trip. A contract that refuses comes back as null. */
export async function batch(reqs, size = 40) {
  const parts = [];
  for (let i = 0; i < reqs.length; i += size) parts.push(reqs.slice(i, i + size));
  const out = [];
  for (let i = 0; i < parts.length; i += 3) out.push(...await Promise.all(parts.slice(i, i + 3).map(askAll)));
  return out.flat();
}
export const call = (to, data, block = 'latest') => ['eth_call', [{ to, data }, block]];
export const hex = (n) => '0x' + BigInt(n).toString(16);
export const blockNumber = async () => Number(await rpc('eth_blockNumber'));

// ---------- coins
export async function readCoins(addrs) {
  const f = ['name', 'symbol', 'decimals', 'totalSupply'];
  const r = await batch(addrs.flatMap((a) => f.map((n) => call(a, enc(n)))));
  return addrs.map((address, i) => {
    const [name, symbol, decimals, supply] = f.map((n, k) => (r[i * 4 + k] ? dec(n, r[i * 4 + k]) : null));
    if (decimals == null || supply == null) return null;
    return { address: lower(address), name: name || 'No name', symbol: symbol || '???', decimals: Number(decimals), supply };
  });
}

// ---------- routes. A route turns ETH into the coin and back.
const FEES = [100, 500, 3000, 10000];
const path = (hops) => encodePacked(hops.map((_, i) => (i % 2 ? 'uint24' : 'address')), hops);
const flip = (hops) => [...hops].reverse();
/** Walk V4 pools from a starting currency, giving the hop list the router wants. */
function walk(keys, start) {
  let at = lower(start);
  return keys.map((k) => {
    const next = lower(k.currency0) === at ? lower(k.currency1) : lower(k.currency0);
    at = next;
    return { intermediateCurrency: next, fee: k.fee, tickSpacing: k.tickSpacing, hooks: k.hooks, hookData: '0x' };
  });
}
const v4Quote = (keys, start, amt) => call(ADDR.v4Quoter, enc('quoteExactInput', [{ exactCurrency: start, path: walk(keys, start), exactAmount: amt }], v4Abi));
const v4Read = (d) => dec('quoteExactInput', d, v4Abi)?.[0] ?? 0n;

/** Quote selling `amount` of the coin on a route. Request plus decoder. */
function sellQuote(route, coin, amount) {
  if (route.kind === 'v3') return { req: call(ADDR.v3Quoter, enc('quoteExactInput', [path(flip(route.hops)), amount])), read: (d) => dec('quoteExactInput', d)?.[0] ?? 0n };
  if (route.kind === 'v4') return { req: v4Quote(flip(route.keys), coin, amount), read: v4Read };
  return { req: call(route.pair, enc('getReserves')), read: (d) => { const r = dec('getReserves', d); if (!r) return 0n; const [rin, rout] = coin < ADDR.weth ? [r[0], r[1]] : [r[1], r[0]]; return v2Out(amount, rin, rout); } };
}
export const v2Out = (x, rin, rout) => (x <= 0n || rin <= 0n ? 0n : (x * 997n * rout) / (rin * 1000n + x * 997n));

export const TIERS = [[100, 1], [500, 10], [3000, 60], [10000, 200]];
export const plainKey = (x, y, [fee, tickSpacing]) => {
  const [currency0, currency1] = x < y ? [x, y] : [y, x];
  return { currency0, currency1, fee, tickSpacing, hooks: ZERO };
};
/** Dollars per ETH, from a small sale so thin pools don't distort it. */
export async function ethPrice() {
  const bit = 10n ** 16n, fees = [500, 3000, 100];
  const r = await batch([
    ...fees.map((f) => call(ADDR.v3Quoter, enc('quoteExactInput', [path([ADDR.weth, f, ADDR.usd]), bit]))),
    ...TIERS.map((t) => v4Quote([plainKey(ZERO, ADDR.usd, t)], ZERO, bit)),
  ]);
  const q = r.map((d, i) => (!d ? 0n : i < 3 ? dec('quoteExactInput', d)?.[0] ?? 0n : v4Read(d)));
  const v3 = [0, 1, 2].reduce((a, b) => (q[b] > q[a] ? b : a));
  const best = q.reduce((a, b) => (b > a ? b : a));
  if (!best) throw new Error('No ETH price right now');
  return { usd: Number(best) / 1e4, fee: fees[v3] };
}

/** First block where `after(answer)` is true, asking 15 blocks per trip. Null if history is missing. */
export async function firstBlock(latest, ask, after) {
  let lo = 0, hi = latest;
  while (hi - lo > 1) {
    const n = Math.min(15, hi - lo - 1), pts = Array.from({ length: n }, (_, i) => lo + Math.max(i + 1, Math.floor(((hi - lo) * (i + 1)) / (n + 1))));
    const got = await batch(pts.map(ask));
    if (got.includes(null)) return null;
    const at = got.findIndex(after);
    if (at === -1) lo = pts[n - 1]; else { hi = pts[at]; if (at > 0) lo = pts[at - 1]; }
  }
  return hi;
}
export const birthBlock = (address, latest) => firstBlock(latest, (b) => ['eth_getCode', [address, hex(b)]], (c) => c !== '0x');

/**
 * Every way we know to turn ETH into this coin. `map` is the shipped coin list: pools seen trading,
 * and for each currency the best paths from ETH to it (home4 for V4 pools, home3 for V3).
 */
export async function findRoutes(coin, usdFee, born, latest, map) {
  const known = map.pools.filter((k) => k.currency0 === coin || k.currency1 === coin).sort((a, b) => b.n - a.n).slice(0, 12);
  const reqs = [
    ...FEES.map((f) => call(ADDR.v3Factory, enc('getPool', [coin, ADDR.weth, f]))),
    ...FEES.map((f) => call(ADDR.v3Factory, enc('getPool', [coin, ADDR.usd, f]))),
    call(ADDR.v2Factory, enc('getPair', [coin, ADDR.weth])),
  ];
  const pad = '0x' + coin.slice(2).padStart(64, '0');
  if (born) for (const t of [[TOPIC.v4Init, null, pad], [TOPIC.v4Init, null, null, pad]])
    for (let k = 0; k < 4 && born + k * 1000 <= latest; k++) reqs.push(['eth_getLogs', [{ address: ADDR.v4Manager, fromBlock: hex(born + k * 1000), toBlock: hex(Math.min(latest, born + k * 1000 + 999)), topics: t }]]);
  const r = await batch(reqs);
  const pool = (d) => (d && !/^0x0*$/.test(d) ? '0x' + d.slice(-40) : null);
  const routes = [];
  FEES.forEach((f, i) => { const p = pool(r[i]); if (p) routes.push({ kind: 'v3', hops: [ADDR.weth, f, coin], pool: p, label: `Uniswap V3, ${f / 1e4}% pool` }); });
  FEES.forEach((f, i) => { const p = pool(r[4 + i]); if (p && coin !== ADDR.usd) routes.push({ kind: 'v3', hops: [ADDR.weth, usdFee, ADDR.usd, f, coin], pool: p, label: `Uniswap V3 through USDT0` }); });
  const pair = pool(r[8]); if (pair) routes.push({ kind: 'v2', pair, pool: pair, label: 'Uniswap V2' });
  const keys = new Map();
  const add = (k) => keys.set([k.currency0, k.currency1, k.fee, k.tickSpacing, k.hooks].join().toLowerCase(), k);
  r.slice(9).flat().filter(Boolean).forEach((l) => add(readInit(l)));
  known.forEach((k) => keys.set([k.currency0, k.currency1, k.fee, k.tickSpacing, k.hooks].join().toLowerCase(), k));
  for (const t of TIERS) { add(plainKey(ZERO, coin, t)); if (coin !== ADDR.usd) add(plainKey(ADDR.usd, coin, t)); }
  for (const k of [...keys.values()].slice(0, 24)) {
    const other = lower(k.currency0) === coin ? lower(k.currency1) : lower(k.currency0);
    const tag = k.hooks === ZERO ? '' : ', launchpad pool';
    if (other === ZERO) routes.push({ kind: 'v4', keys: [k], label: 'Uniswap V4' + tag });
    else for (const home of map.home4[other] || []) if (!home.some((h) => h.currency0 === coin || h.currency1 === coin)) routes.push({ kind: 'v4', keys: [...home, k], label: `Uniswap V4, ${home.length + 1} steps` + tag });
  }
  for (const p of map.v3.filter((x) => x.a === coin || x.b === coin).sort((x, y) => y.n - x.n).slice(0, 6)) {
    const other = p.a === coin ? p.b : p.a;
    if (other !== ADDR.weth) for (const home of map.home3[other] || []) if (!home.includes(coin)) routes.push({ kind: 'v3', hops: [...home, p.fee, coin], label: `Uniswap V3, ${(home.length + 1) / 2} steps` });
    else if (!FEES.includes(p.fee)) routes.push({ kind: 'v3', hops: [ADDR.weth, p.fee, coin], label: 'Uniswap V3' });
  }
  return routes;
}
function readInit(l) {
  const [fee, tickSpacing, hooks] = decodeAbiParameters([{ type: 'uint24' }, { type: 'int24' }, { type: 'address' }, { type: 'uint160' }, { type: 'int24' }], l.data);
  return { currency0: '0x' + l.topics[2].slice(-40), currency1: '0x' + l.topics[3].slice(-40), fee, tickSpacing, hooks: lower(hooks) };
}
/** ETH out for each amount, on each route. */
export async function quoteSells(routes, coin, amounts) {
  const q = routes.flatMap((r) => amounts.map((a) => sellQuote(r, coin, a)));
  const res = await batch(q.map((x) => x.req));
  return routes.map((route, i) => ({ route, out: amounts.map((_, k) => { const d = res[i * amounts.length + k]; return d ? q[i * amounts.length + k].read(d) : 0n; }) }));
}

/** Dollar coins out when a V3 coin is sold straight into dollars, skipping the trip back to ETH. */
export async function quoteDollars(routes, coin, amounts, dollars) {
  const legs = new Map();
  for (const r of routes) if (r.kind === 'v3') { const [d, f] = r.hops.slice(-3); if (dollars.has(d)) legs.set(d + f, [coin, f, d]); }
  const list = [...legs.values()], r = await batch(list.flatMap((h) => amounts.map((a) => call(ADDR.v3Quoter, enc('quoteExactInput', [path(h), a])))));
  return list.map((h, i) => ({ dollar: h[2], out: amounts.map((_, k) => { const d = r[i * amounts.length + k]; return Number((d && dec('quoteExactInput', d)?.[0]) || 0n) / 1e6; }) }));
}

/** Coins out for `wei` of ETH on each route. */
export async function quoteBuys(routes, wei) {
  const r = await batch(routes.map((x) => (x.kind === 'v3' ? call(ADDR.v3Quoter, enc('quoteExactInput', [path(x.hops), wei])) : x.kind === 'v4' ? v4Quote(x.keys, ZERO, wei) : call(x.pair, enc('getReserves')))));
  return routes.map((route, i) => ({ route, out: !r[i] || route.kind === 'v2' ? 0n : route.kind === 'v3' ? dec('quoteExactInput', r[i])?.[0] ?? 0n : v4Read(r[i]) }));
}

// ---------- building real transactions. The test sale and a wallet swap use the same ones.
const far = () => BigInt(Math.floor(Date.now() / 1000) + 1800);
const v3Path = (route, sell) => path(sell ? flip(route.hops) : route.hops);
const HOP = { name: 'path', type: 'tuple[]', components: [{ name: 'intermediateCurrency', type: 'address' }, { name: 'fee', type: 'uint24' }, { name: 'tickSpacing', type: 'int24' }, { name: 'hooks', type: 'address' }, { name: 'hookData', type: 'bytes' }] };
function v4Execute(keys, start, end, amt, min) {
  const params = { type: 'tuple', components: [{ name: 'cin', type: 'address' }, HOP, { name: 'i', type: 'uint128' }, { name: 'o', type: 'uint128' }] };
  const swap = encodeAbiParameters([params], [{ cin: start, path: walk(keys, start), i: amt, o: min }]);
  const cur = [{ type: 'address' }, { type: 'uint256' }];
  // swap exact in, pay what we owe, take what we're owed
  const input = encodeAbiParameters([{ type: 'bytes' }, { type: 'bytes[]' }], ['0x070c0f', [swap, encodeAbiParameters(cur, [start, amt]), encodeAbiParameters(cur, [end, min])]]);
  return enc('execute', ['0x10', [input], far()]);
}
export function buyTxs(route, coin, who, wei, min = 0n) {
  if (route.kind === 'v3') return [{ to: ADDR.v3Router, value: hex(wei), data: enc('exactInput', [{ path: v3Path(route, false), recipient: who, amountIn: wei, amountOutMinimum: min }]) }];
  if (route.kind === 'v4') return [{ to: ADDR.universal, value: hex(wei), data: v4Execute(route.keys, ZERO, coin, wei, min) }];
  return null;
}
/** Some coins give Permit2 a standing approval and refuse a second one, so look before approving. */
export async function allowed(route, coin, who) {
  const spender = route.kind === 'v3' ? ADDR.v3Router : ADDR.permit2;
  const [r] = await batch([call(coin, enc('allowance', [who, spender]))]);
  return (r && dec('allowance', r)) ?? 0n;
}
export function sellTxs(route, coin, who, amt, min = 0n, has = 0n) {
  if (route.kind === 'v3') return [
    ...(has >= amt ? [] : [{ to: coin, data: enc('approve', [ADDR.v3Router, amt]) }]),
    { to: ADDR.v3Router, data: enc('multicall', [far(), [enc('exactInput', [{ path: v3Path(route, true), recipient: '0x0000000000000000000000000000000000000002', amountIn: amt, amountOutMinimum: min }]), enc('unwrapWETH9', [min, who])]]) }];
  if (route.kind === 'v4') return [
    ...(has >= amt ? [] : [{ to: coin, data: enc('approve', [ADDR.permit2, amt]) }]),
    { to: ADDR.permit2, data: enc('approve', [coin, ADDR.universal, amt, Number(far())], permitAbi) },
    { to: ADDR.universal, data: v4Execute(flip(route.keys), coin, ZERO, amt, min) }];
  return null;
}
const TESTER = '0x00000000000000000000000000000000c0ffee11';
/** Run transactions on a throwaway copy of Ink. Blocks is a list of lists. */
export async function simulate(blocks, who, giveWei, at = 'latest') {
  const st = blocks.map((txs, i) => ({
    ...(i === 0 && giveWei ? { stateOverrides: { [who]: { balance: hex(giveWei) } } } : {}),
    calls: txs.map((t) => ({ from: who, ...t })),
  }));
  const r = await rpc('eth_simulateV1', [{ blockStateCalls: st }, at]);
  return r.map((b) => b.calls);
}
const good = (c) => BigInt(c.status) === 1n;
/** Buy, wait a block, sell everything. A coin is only called unsellable when it fails twice. */
export async function testSale(route, coin, wei) {
  const t = await trySale(route, coin, wei);
  return t.sold ? t : trySale(route, coin, wei);
}
/** Every step runs on the same block, so a trade landing midway can't change the amount we hold. */
async function trySale(route, coin, wei) {
  const at = hex(await blockNumber());
  const bal = { to: coin, data: enc('balanceOf', [TESTER]) }, give = wei + 10n ** 18n;
  if (route.kind === 'v2') return testSaleV2(route, coin, wei, bal, give, at);
  const buy = buyTxs(route, coin, TESTER, wei);
  const [a] = await simulate([[...buy, bal]], TESTER, give, at);
  if (!good(a[0])) return { bought: false };
  const got = BigInt(a[a.length - 1].returnData);
  if (!got) return { bought: false };
  const has = await allowed(route, coin, TESTER);
  const mc = { to: '0xca11bde05977b3631167028862be2a173976ca11', data: '0x4d2301cc' + TESTER.slice(2).padStart(64, '0') };
  const [, s] = await simulate([[...buy], [mc, ...sellTxs(route, coin, TESTER, got, 0n, has), mc]], TESTER, give, at);
  const ok = s.slice(1, -1).every(good);
  return { bought: true, got, sold: ok, back: ok ? BigInt(s[s.length - 1].returnData) - BigInt(s[0].returnData) : 0n };
}
async function testSaleV2(route, coin, wei, bal, give, at) {
  const { pair } = route, res = { to: pair, data: enc('getReserves') }, coin0 = coin < ADDR.weth;
  const pairCoin = { to: coin, data: enc('balanceOf', [pair]) };
  const split = (d) => { const r = dec('getReserves', d); return coin0 ? [r[0], r[1]] : [r[1], r[0]]; };
  const [rc, rw] = split(await rpc('eth_call', [res, at]));
  const out = v2Out(wei, rw, rc);
  const buy = [{ to: ADDR.weth, value: hex(wei), data: enc('deposit') }, { to: ADDR.weth, data: enc('transfer', [pair, wei]) }, { to: pair, data: enc('swap', [coin0 ? out : 0n, coin0 ? 0n : out, TESTER, '0x']) }];
  const [a] = await simulate([[...buy, bal]], TESTER, give, at);
  if (!a.slice(0, 3).every(good)) return { bought: false };
  const got = BigInt(a[3].returnData);
  const send = { to: coin, data: enc('transfer', [pair, got]) };
  const [, b] = await simulate([buy, [res, send, pairCoin]], TESTER, give, at);
  if (!good(b[1])) return { bought: true, got, sold: false, back: 0n };
  const [rc2, rw2] = split(b[0].returnData);
  const back = v2Out(BigInt(b[2].returnData) - rc2, rc2, rw2);
  const [, s] = await simulate([buy, [send, { to: pair, data: enc('swap', [coin0 ? 0n : back, coin0 ? back : 0n, TESTER, '0x']) }]], TESTER, give, at);
  return { bought: true, got, sold: s.every(good), back: s.every(good) ? back : 0n };
}

// ---------- who is trading right now
export async function recentSwaps(from, to) {
  return rpc('eth_getLogs', [{ fromBlock: hex(from), toBlock: hex(to), topics: [[TOPIC.v3, TOPIC.v2, TOPIC.v4]] }]);
}
/** Turn swap logs into coins, most-traded first, and the V4 pools they use. */
export async function coinsInSwaps(logs) {
  const pools = new Map();
  for (const l of logs) { const v4 = l.topics[0] === TOPIC.v4; if (v4 && lower(l.address) !== ADDR.v4Manager) continue; const k = v4 ? l.topics[1] : lower(l.address); const p = pools.get(k) || { v4, n: 0 }; p.n++; pools.set(k, p); }
  const list = [...pools];
  const r = await batch(list.flatMap(([k, p]) => (p.v4 ? [call(ADDR.v4Positions, enc('poolKeys', [k.slice(0, 52)]))] : [call(k, enc('token0')), call(k, enc('token1')), call(k, enc('factory')), call(k, enc('fee'))])));
  const count = new Map(), outside = new Map(), keys = [], v3 = []; let i = 0;
  for (const [, p] of list) {
    let pair, foreign = false;
    if (p.v4) { const k = r[i] && dec('poolKeys', r[i]); i++; pair = k ? [k[0], k[1]] : []; if (k && k[3]) keys.push({ currency0: lower(k[0]), currency1: lower(k[1]), fee: k[2], tickSpacing: k[3], hooks: lower(k[4]), n: p.n }); } else { pair = [r[i], r[i + 1]].map((d) => d && '0x' + d.slice(-40)); const from = '0x' + (r[i + 2] || '').slice(-40), fee = r[i + 3] && Number(BigInt(r[i + 3]));
      if (from === ADDR.v3Factory && fee) v3.push({ a: lower(pair[0]), b: lower(pair[1]), fee, n: p.n }); else foreign = from !== ADDR.v2Factory || !pair.includes(ADDR.weth);
      i += 4; }
    for (const a of pair) if (a && lower(a) !== ZERO) { count.set(lower(a), (count.get(lower(a)) || 0) + p.n); if (foreign) outside.set(lower(a), (outside.get(lower(a)) || 0) + p.n); }
  }
  return { coins: [...count].sort((a, b) => b[1] - a[1]), keys, v3, outside };
}
