import * as C from './chain.js';
import * as K from './check.js';
import * as S from './swap.js';
import { Window, live, pastDay } from './art.js';
import { receiptImage, give } from './share.js';

const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
const main = $('#main');
// Coin names come from strangers, so everything passes through here before it reaches the page.
const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (x) => (x == null ? '–' : x > 0 && x < 0.01 ? '<$0.01' : x.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: x >= 10000 ? 0 : 2, minimumFractionDigits: x >= 10000 ? 0 : 2 }));
const small = (x) => (!x ? '$0' : x >= 0.01 ? money(x) : '$' + x.toFixed(Math.min(18, 2 - Math.floor(Math.log10(x)))));
const count = (x) => x.toLocaleString('en-US', { maximumFractionDigits: x > 100 ? 0 : 4 });
const cut = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const day = (t, o = { day: 'numeric', month: 'long', year: 'numeric' }) => new Date(t).toLocaleDateString('en-GB', o);
const toast = (t) => { $('#toast').innerHTML = `<p>${e(t)}</p>`; clearTimeout(toast.t); toast.t = setTimeout(() => { $('#toast').innerHTML = ''; }, 5000); };
const plain = (err) => (err?.code === 4001 ? 'You cancelled it in your wallet.' : /insufficient funds/i.test(err?.message) ? 'There isn’t enough ETH on Ink in your wallet for that. Leave a little for gas too.' : err?.message || 'Something went wrong. Try again.');
let visit = 0;

// ---------- the counter
const HOLD = [['$100', { usd: 100 }], ['$1,000', { usd: 1000 }], ['$10,000', { usd: 10000 }], ['1% of all coins', { share: 1 }]];
let hold = HOLD[1][1];
const askForm = () => `<form class="ask" id="ask"><label for="addr">Coin or wallet address on Ink</label>
  <div class="row"><input id="addr" name="addr" placeholder="0x… or a ticker like BERT" autocomplete="off" spellcheck="false" list="names"><button class="btn">Check it</button></div>
  <datalist id="names"></datalist>
  <div class="chips" role="group" aria-label="How much you hold"><span>Say I hold</span>${HOLD.map(([t, h], i) => `<button type="button" data-h="${i}" aria-pressed="${h === hold}">${t}</button>`).join('')}</div>
  <p class="err" role="alert"></p></form>`;
function wireAsk() {
  const f = $('#ask'); if (!f) return;
  K.coinBook().then((d) => { $('#names').innerHTML = d.coins.slice(0, 120).map((c) => `<option value="${e(c.symbol)}">${e(c.name)}</option>`).join(''); }).catch(() => {});
  $$('[data-h]', f).forEach((b) => { b.onclick = () => {
    hold = HOLD[b.dataset.h][1]; $$('[data-h]', f).forEach((x) => x.setAttribute('aria-pressed', x === b));
    if (location.hash.startsWith('#/coin/')) route();
  }; });
  f.onsubmit = async (ev) => {
    ev.preventDefault(); const v = f.addr.value.trim(), err = $('.err', f), b = $('.btn', f); err.textContent = '';
    try {
      b.disabled = true; let a = v;
      if (!C.isAddr(v)) {
        const hits = (await K.coinBook()).coins.filter((c) => c.symbol.toLowerCase() === v.toLowerCase()), hit = hits[0];
        if (hits.length > 1) { replay(err, 'told'); err.innerHTML = `${hits.length} coins use that ticker. Which one? ${hits.map((c) => `<a href="#/coin/${c.address}">${e(c.name)} (${cut(c.address)})</a>`).join(', ')}`; return; }
        if (!hit) { replay(f.addr, 'no'); err.textContent = v ? 'We don’t know that ticker. Paste the coin’s address instead.' : 'Paste an address first.'; return; }
        a = hit.address;
      }
      const code = await C.rpc('eth_getCode', [a, 'latest']);
      const coin = code !== '0x' && (await C.readCoins([a]))[0];
      location.hash = `#/${coin ? 'coin' : 'wallet'}/${a.toLowerCase()}`;
    } catch (x) { err.textContent = plain(x); } finally { b.disabled = false; }
  };
}
const DRIP = '<svg class="drip" viewBox="0 0 100 130" aria-hidden="true"><path d="M9.5 4H90.5A5.5 5.5 0 0 1 90.5 15H9.5A5.5 5.5 0 0 1 9.5 4ZM15.5 12h7v16h-7zM77.5 12h7v16h-7zM46.5 12h7v32h-7z"/><circle cx="19" cy="41" r="15"/><circle cx="81" cy="41" r="15"/><path class="drop" d="M50 32C53 50.1 71.5 61.7 71.5 75A21.5 21.5 0 0 1 28.5 75C28.5 61.7 47 50.1 50 32Z"/></svg>';
const waiting = (t) => `<div class="receipt wait">${DRIP}<b>${e(t)}…</b><span class="feed" aria-hidden="true"></span><p>This takes a few seconds. We’re running real trades on a copy of Ink.</p></div>`;
/** Change the loading message without restarting the drip. */
const wait = (el, t) => { const b = $('.wait b', el); if (b) tell(b, t + '…'); else el.innerHTML = waiting(t); };
const desk = (id, extra = '') => `<section class="band counter" id="${id}"><div class="in desk"><div><div class="slot"></div><div class="roll">${waiting('Warming up the printer')}</div></div><div class="card">${extra}</div></div></section>`;

const still = matchMedia('(prefers-reduced-motion: reduce)');
/** Roll a number from one value to another. The exact figure is always what's left on the page. */
function roll(el, from, to, { wait = 0, len = 900, show = money } = {}) {
  const end = show(to); el.textContent = end;
  if (still.matches || from === to || !Number.isFinite(from + to)) return;
  const t0 = performance.now() + wait;
  el.setAttribute('aria-label', end); el.textContent = show(from);
  const go = (t) => { const k = Math.min(1, Math.max(0, (t - t0) / len)); el.textContent = k === 1 ? end : show(from + (to - from) * (1 - (1 - k) ** 3)); if (k < 1 && el.isConnected) requestAnimationFrame(go); };
  requestAnimationFrame(go);
}
/** Replay a one-off CSS animation. */
const replay = (el, name) => { el.classList.remove(name); void el.offsetWidth; el.classList.add(name); };
const tell = (el, t) => { el.textContent = t; replay(el, 'told'); };
const seen = 'IntersectionObserver' in window && new IntersectionObserver((l) => l.forEach((x) => { if (x.isIntersecting) { x.target.classList.add('here'); seen.unobserve(x.target); } }), { rootMargin: '0px 0px -8% 0px' });
const reveal = () => $$('.rv, .panel', main).forEach((el) => (seen && !still.matches ? seen.observe(el) : el.classList.add('here')));

function receipt(r) {
  const c = r.coin;
  return `<article class="receipt"><h3>${e(c.symbol)}</h3><div>${e(c.name)}</div><hr>
  <dl><dt>You hold</dt><dd>${count(r.amount)}</dd><dt>On paper</dt><dd>${money(r.paper)}</dd><dt>Test buy</dt><dd>${money(r.test.inUsd)}</dd><dt>Test sale</dt><dd>${r.test.sold ? money(r.test.backUsd) : r.test.bought ? 'Refused' : 'Not run'}</dd></dl><hr>
  <div>Would really fetch</div><div class="fetch">${money(r.real)}</div>
  <div class="stamp ${r.keep > 0.9 ? 'ok' : ''}">${e(r.stamp)}</div><hr>
  <small>${e(r.route.label)}<br>Ink block ${r.block}<br>${r.at.toLocaleString('en-GB')}</small></article>`;
}
function report(r) {
  const g = r.report;
  return `<div class="gradehead"><b class="${'DF'.includes(g.letter) ? 'bad' : ''}">${g.letter}</b><div><h2>Report card</h2><p>${r.blind ? 'Most of its trades happen in pools we can’t read yet, so we won’t grade it. It probably fetches more than this.' : `${g.total} out of 100`}${!r.blind && r.depth > 0.5 && r.test.sold ? ', held at D because it barely sells' : ''}</p></div></div>
  <ul class="marks">${g.rows.map((x, i) => `<li><div><span>${x.name}</span><span>${x.got}/${x.of}</span></div><div class="bar"><i style="width:${(x.got / x.of) * 100}%;animation-delay:${0.15 + i * 0.12}s"></i></div><p>${e(x.says)}</p></li>`).join('')}</ul>`;
}
const nothing = (r) => `<article class="receipt"><h3>${r.coin ? e(r.coin.symbol) : 'Not a coin'}</h3><hr><p>${r.blind ? 'This coin trades in pools we can’t read yet, so we can’t price it. That says nothing bad about the coin.' : r.none === 'pool' ? 'We found no Uniswap pool on Ink that will take this coin. It may trade somewhere we don’t look, so this isn’t proof it’s worthless.' : 'There’s no coin at this address on Ink. Check it was copied in full.'}</p><div class="stamp">${r.blind ? 'Can’t say' : 'No offer'}</div></article>`;

async function runCheck(sec, address, full, mine) {
  const paper = $('.roll', sec), card = $('.card', sec);
  try {
    const r = await K.checkCoin(address, hold, (t) => { if (mine()) wait(paper, t); });
    if (!mine()) return;
    replay(paper, 'print');
    if (r.none) { paper.innerHTML = nothing(r); card.innerHTML = full ? '' : '<h2>No verdict on this one</h2><p>Paste another coin above and we’ll check it.</p>'; return; }
    paper.innerHTML = receipt(r); roll($('.fetch', paper), 0, r.real, { wait: 700 });
    card.innerHTML = report(r) + `<div class="acts">${full ? '<button class="btn blue" id="share">Share the receipt</button>' : `<a class="btn blue" href="#/coin/${r.address}">Open its page</a>`}<a class="btn plain" href="#/practice/${r.address}">Try it with play money</a></div>` + (full ? tradeBox(r) : '');
    if (full) { $('#share').onclick = async () => give(await receiptImage(r, money), `pawnky-${r.address.slice(2, 8)}.png`, `${r.coin.symbol}: ${money(r.paper)} on paper, ${money(r.real)} for real`); wireTrade(r); }
  } catch (x) { if (mine()) paper.innerHTML = `<article class="receipt"><h3>Printer jam</h3><hr><p>${e(plain(x))}</p><p><button class="btn small" id="again">Try again</button></p></article>`, $('#again').onclick = () => runCheck(sec, address, full, mine); }
}

// ---------- real swaps
const tradeBox = (r) => `<form class="trade" id="trade"><h3>Swap ${e(r.coin.symbol)} for real</h3>
  <div class="chips" role="group" aria-label="Buy or sell"><button type="button" data-side="buy" aria-pressed="true">Buy with ETH</button><button type="button" data-side="sell" aria-pressed="false">Sell for ETH</button></div>
  <div><label for="amt">ETH to spend</label><input id="amt" inputmode="decimal" autocomplete="off" placeholder="0.01"></div>
  <p id="quote" role="status">We rehearse your exact swap first and warn you before a bad buy. If it would fail, your wallet never opens. The most the price can slip is 1%.</p>
  <button class="btn" id="go">${S.me ? 'Rehearse the swap' : 'Connect wallet'}</button></form>`;
/** Show or clear the bad-buy warning above a buy button. */
const guard = (btn, v, go) => {
  btn.parentNode.querySelector('.guard')?.remove(); btn.classList.toggle('risky', v?.level === 'warn'); if (go) btn.textContent = go;
  if (v && v.level !== 'ok') { const d = document.createElement('div'); d.className = 'guard'; d.setAttribute('role', 'alert'); d.innerHTML = `<b>${e(v.title)}</b><p>${e(v.text)}</p>`; btn.before(d); }
};
const parse = (v, dec) => { if (!/^\d*\.?\d*$/.test(v) || !/\d/.test(v)) return 0n; const [a, b = ''] = v.split('.'); return BigInt((a || '0') + b.slice(0, dec).padEnd(dec, '0')); };
// Phone browsers have no wallet inside, so offer to reopen the page where there is one.
const openIn = () => (!window.ethereum && matchMedia('(pointer:coarse)').matches ? `<span class="open"><a class="btn small plain" href="https://link.metamask.io/dapp/${location.host}/">Open in MetaMask</a><a class="btn small plain" href="https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(location.origin + '/')}">Open in Coinbase Wallet</a></span>` : '');
function wireTrade(r) {
  const f = $('#trade'), go = $('#go'), q = $('#quote'); let side = 'buy', plan = null;
  const reset = () => { plan = null; guard(go, null, S.me ? 'Rehearse the swap' : 'Connect wallet'); };
  $$('[data-side]', f).forEach((b) => { b.onclick = () => { side = b.dataset.side; $$('[data-side]', f).forEach((x) => x.setAttribute('aria-pressed', x === b)); $('label', f).textContent = side === 'buy' ? 'ETH to spend' : `${r.coin.symbol} to sell`; f.amt.value = ''; q.textContent = ''; f.classList.toggle('selling', side === 'sell'); f.amt.oninput(); }; });
  f.amt.oninput = () => { reset(); $$('[data-eth]', f).forEach((x) => x.setAttribute('aria-pressed', x.dataset.eth === f.amt.value)); };
  $$('[data-eth]', f).forEach((b) => { b.onclick = () => { if (go.disabled) return; f.amt.value = b.dataset.eth; f.amt.oninput(); if (S.me) f.requestSubmit(); }; });
  addEventListener('wallet', () => f.isConnected && reset());
  f.onsubmit = async (ev) => {
    ev.preventDefault(); go.disabled = true;
    try {
      if (!S.me) { await S.connect(); reset(); if (!f.amt.value) { tell(q, 'Wallet connected. Pick an amount.'); return; } }
      if (plan && Date.now() - plan.at < 45000) {
        const hash = await S.send(plan.txs, (t) => tell(q, t));
        q.innerHTML = `Done. <a href="${C.EXPLORER}/tx/${e(hash)}" target="_blank" rel="noopener">See it on Ink</a>`; f.amt.value = ''; reset(); return;
      }
      const amount = parse(f.amt.value.trim(), side === 'buy' ? 18 : r.coin.decimals);
      if (!amount) { replay(f.amt, 'no'); tell(q, 'Type an amount first.'); return; }
      tell(q, 'Rehearsing on a copy of Ink…');
      const typed = f.amt.value, was = side, next = await S.prepare(r.coin, r.routes, side, amount);
      const v = side === 'buy' ? await K.buyCheck(next.route, r.coin.address, amount, next.out) : null;
      if (f.amt.value !== typed || side !== was) { reset(); tell(q, 'You changed the amount. Rehearse it again.'); return; }
      if (v?.level === 'stop') { reset(); tell(q, ''); guard(go, v); return; }
      plan = { ...next, at: Date.now() };
      const show = (n) => (side === 'buy' ? `${count(K.units(n, r.coin.decimals))} ${r.coin.symbol}` : `${count(K.units(n, 18))} ETH`);
      tell(q, `Rehearsal passed. You get about ${show(plan.out)}, never less than ${show(plan.min)}.${plan.txs.length > 1 ? ` Your wallet will ask ${plan.txs.length} times.` : ''}${v?.level === 'ok' ? ` ${v.text}` : ''}`);
      guard(go, v, v?.level === 'warn' ? 'Buy anyway' : 'Swap for real');
    } catch (x) { plan = null; reset(); tell(q, plain(x)); if (!S.me) q.insertAdjacentHTML('beforeend', openIn()); } finally { go.disabled = false; }
  };
}

// ---------- our own coin
const OURS = $('#ca')?.textContent.trim().toLowerCase();
const buySpot = () => (OURS ? `<section class="band soft" id="buy"><div class="in split"><div><h2>Buy $PAWNKY here</h2><p>Connect your wallet, tap an amount and confirm. The coins go straight to your wallet. Pawnky never holds your money.</p>
  <dl class="now"><div><dt>$25 buys about</dt><dd id="gets">…</dd></div><div><dt>Sold straight back</dt><dd id="back">…</dd></div></dl>
  <p class="tiny">This is our own coin. Fees take about 4% each time you buy or sell. Tokens are risky and can go to zero, so only spend what you can lose.</p></div>
  <form class="trade" id="trade"><div class="chips" role="group" aria-label="Buy or sell"><button type="button" data-side="buy" aria-pressed="true">Buy</button><button type="button" data-side="sell" aria-pressed="false">Sell</button></div>
  <div class="chips quick" role="group" aria-label="Quick amounts in ETH">${['0.005', '0.01', '0.025', '0.05'].map((x) => `<button type="button" data-eth="${x}" aria-pressed="false">${x} ETH</button>`).join('')}</div>
  <div><label for="amt">ETH to spend</label><input id="amt" inputmode="decimal" autocomplete="off" placeholder="0.01"></div>
  <p id="quote" role="status">We test your exact buy first. If it would fail, your wallet never opens. The most the price can slip is 1%.</p>
  <button class="btn" id="go" disabled>Getting the price</button></form></div></section>` : '');
async function wireBuy(mine) {
  if (!OURS) return;
  try {
    const coin = (await K.coinBook()).coins.find((c) => c.address === OURS) || (await C.readCoins([OURS]))[0], p = await K.price(coin, { quick: true });
    if (!mine()) return;
    if (!p.routes.length) throw new Error('We couldn’t find the pool just now.');
    wireTrade({ coin, routes: p.routes });
    const go = $('#go'); go.disabled = false; go.textContent = S.me ? 'Rehearse the swap' : 'Connect wallet';
    const spend = K.wei(25, p.eth), top = (await C.quoteBuys(p.routes, spend)).reduce((a, b) => (!a || b.out > a.out ? b : a), null), t = await C.testSale(top.route, OURS, spend);
    if (!mine()) return;
    tell($('#gets'), `${count(K.units(top.out, coin.decimals))} PAWNKY`); tell($('#back'), t.sold ? money(K.toUsd(t.back, p.eth)) : 'Didn’t sell');
  } catch (x) {
    if (!mine()) return;
    const go = $('#go'); if (go.disabled) { tell($('#quote'), plain(x)); go.type = 'button'; go.disabled = false; go.textContent = 'Try again'; go.onclick = route; }
    $$('.now dd').forEach((d) => { if (d.textContent === '…') d.textContent = 'Try later'; });
  }
}

// ---------- pages
const STEP = [
  ['We buy a little', 'We copy Ink as it is this second and buy $25 of the coin on the copy. No real money moves.', '<rect x="8" y="8" width="44" height="44" rx="8"/><rect class="slide" x="28" y="28" width="44" height="44" rx="8" fill="#fff"/><circle class="slide" cx="50" cy="50" r="9" fill="#ffc91f"/>'],
  ['We try to sell it', 'In the next block we sell all of it. Coins built to trap you fail here, whatever their website says.', '<g class="spin"><path d="M14 40a26 26 0 0 1 45-18M66 40a26 26 0 0 1-45 18"/><path d="M60 10v13H47M20 70V57h13"/></g><circle cx="40" cy="40" r="9" fill="#ffc91f"/>'],
  ['We price your whole bag', 'Selling $25 is easy. We ask the pool what it would pay for everything you hold, and print that.', '<path d="M18 8h44v62l-7-6-7 6-8-6-8 6-7-6-7 6z" fill="#fff"/><path class="write" d="M28 24h24M28 36h24M28 48h14"/>'],
];
function home(mine) {
  main.innerHTML = `<div id="sample"><section class="band front"><div class="in shop">
    <div class="hero"><h1>${'What would your coins really fetch?'.split(' ').map((w, i) => `<span style="animation-delay:${i * 0.07}s">${w}</span>`).join(' ')}</h1><p class="lead">The price on the chart isn’t what you’d get. Paste a coin. We’ll test-sell it on a copy of Ink and print you the honest number.</p>${askForm()}</div>
    <div class="printer sign"><i class="ball"></i><i class="ball r"></i><div class="slot"></div><div class="roll">${waiting('Warming up the printer')}</div></div></div></section>
    <section class="band soft"><div class="in card wide"><h2>The report card</h2><p>It lands with the receipt.</p></div></section></div>
    ${buySpot().replace('band soft', 'band')}
    <section class="band"><div class="in"><div class="rv"><h2>On the rail</h2><p>Coins people keep trading on Ink. The tag says what $1,000 of each would really fetch.</p></div><div class="tags" id="tags"></div></div></section>
    <section class="band soft"><div class="in"><h2 class="rv">How we know</h2><div class="steps">${STEP.map(([h, p, g]) => `<div class="rv"><svg viewBox="0 0 80 80" aria-hidden="true">${g}</svg><h3>${h}</h3><p>${p}</p></div>`).join('')}</div></div></section>
    <section class="band"><div class="in split"><div class="rv"><h2>We warn you before a bad buy</h2><p>Before your wallet opens, we make the same buy on a copy of Ink and sell it straight back. If you’d overpay, lose too much or couldn’t sell at all, you’ll know before your money moves.</p><a class="btn" href="#/practice">Try it with play money</a></div><div class="rv demo"><p class="k">$500 of BERT</p><dl><div><dt>The price suggests</dt><dd>2.89M</dd><i></i></div><div><dt>You’d get</dt><dd>2.11M</dd><i class="less"></i></div></dl><div class="guard"><b>This looks like a bad buy</b><p>You’d get 27% fewer coins than the current price suggests.</p></div><p class="tiny">A real test on Ink, 30 December 2026</p></div></div></section>
    <section class="gallery"><canvas id="art" role="img" aria-label="Living artwork made from trades happening on Ink"></canvas><div class="pane rv"><div><h2>Ink, painted live</h2><p>Every disc is a pool. Every trade makes it grow.</p></div><p class="tally live" id="artnote">Waiting for trades</p><a class="btn light" href="#/window">Open the window</a></div></section>
    <section class="band"><div class="in duo"><a class="rv" href="#/wallet"><h3>Turn out your pockets</h3><p>Paste a wallet. See what it’s worth on paper, what it would fetch, and its life on Ink as a comic strip.</p><span>Check a wallet</span></a><a class="rv" href="#/practice"><h3>Play money, real prices</h3><p>Start each week with $10,000 that isn’t real. Every trade fills at the price you’d truly get, fees and all.</p><span>Open the ledger</span></a></div></section>`;
  wireAsk(); wireBuy(mine);
  const w = new Window($('#art')); live(w, () => { $('#artnote').textContent = `${w.trades.toLocaleString('en')} trades and counting`; }, mine);
  K.coinBook().then(async (d) => {
    const skip = /usd|weth|^k?btc|dai|eurc/i, list = d.coins.filter((c) => !skip.test(c.symbol) && c.address !== C.ADDR.weth);
    const n = Math.floor(Date.now() / 864e5); runCheck($('#sample'), list.filter((c) => c.away / c.trades < 0.5)[n % 8].address, false, mine);
    const show = list.filter((c) => c.away / c.trades < 0.5).slice(0, 10); $('#tags').innerHTML = show.map((c, i) => `<div class="hook"><a class="tag" style="animation-delay:${i * 0.07}s" href="#/coin/${c.address}"><b>${e(c.symbol)}</b><strong data-a="${c.address}">…</strong><small>for $1,000</small></a></div>`).join('');
    for (const c of show) {
      if (!mine()) return; let t = 'No offer';
      try { const p = await K.price(c, { quick: true }); if (p.blind) t = 'Can’t say'; else if (p.routes.length) { t = money((await K.worth(p.routes, c.address, [BigInt(Math.floor(1000 / p.spot)) || 1n], p.eth))[0]); } } catch { t = 'Try later'; }
      if (mine()) { const x = $(`[data-a="${c.address}"]`); x.textContent = t; x.classList.add('in-now'); }
    }
  }).catch((x) => { if (mine()) $('.roll').innerHTML = `<article class="receipt"><p>${e(plain(x))}</p></article>`; });
}
function buyPage(mine) { main.innerHTML = buySpot() || '<section class="band"><div class="in"><h2>Nothing for sale yet</h2></div></section>'; wireBuy(mine); }
function coinPage(a, mine) {
  main.innerHTML = desk('coin', '<h2>Checking it over</h2><p>We buy some, sell it back, look at who launched it and ask the pool about your whole bag.</p>') + `<section class="band soft"><div class="in"><h2>Check another</h2>${askForm()}</div></section>`;
  wireAsk(); runCheck($('#coin'), a, true, mine);
}

const guy = (x, y, s, mood, line = '#0d1b6b') => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-14 30v26h-9M14 30v26h9" stroke="${line}" stroke-width="7" fill="none" stroke-linecap="round"/><g class="body ${mood}"><g stroke="${line}" stroke-width="7" stroke-linecap="round"><path class="arm" d="M-32 4l-16 ${mood === 'up' ? -20 : 14}"/><path class="arm r" d="M32 4l16 ${mood === 'up' ? -20 : 14}"/></g><circle r="35" fill="#ffc91f" stroke="${line}" stroke-width="6"/><path d="M0 32a32 32 0 0 0 0-64 40 40 0 0 1 0 64" fill="#d99400"/>${mood === 'zz' ? '<path d="M-17-4h11M5-4h11" stroke="#0d1b6b" stroke-width="5"/>' : '<circle cx="-11" cy="-6" r="5" fill="#0d1b6b"/><circle cx="11" cy="-6" r="5" fill="#0d1b6b"/>'}<path d="${mood === 'sad' ? 'M-12 17q12-13 24 0' : 'M-13 8q13 17 26 0'}" stroke="#0d1b6b" stroke-width="5" fill="none" stroke-linecap="round"/></g></g>`;
const panel = (bg, text, art, wide, fit = 'xMidYMax slice') => `<div class="panel ${wide ? 'w' : ''}" style="background:${bg}"><p>${text}</p><svg viewBox="0 0 400 210" preserveAspectRatio="${fit}" aria-hidden="true">${art}</svg></div>`;
function comic(s, p) {
  const m = { month: 'long', year: 'numeric' }, max = Math.max(...s.steps, 1), out = [];
  out.push(panel('#e3e9ff', `${day(s.first)}. Our hero steps onto Ink.`, `<circle cx="330" cy="40" r="26" fill="#ffffff"/><path d="M0 165h400v45H0z" fill="#1433c4"/><path d="M0 165h170v-22H0z" fill="#0d1b6b"/>${guy(120, 84, 1, 'up')}`, true));
  out.push(panel('#f1f3fa', `By now: ${s.total.toLocaleString('en')} transactions. Here’s when they happened.`, `${s.steps.map((n, i) => `<rect class="grow" style="animation-delay:${(0.3 + i * 0.025).toFixed(3)}s" x="${14 + i * 10.4}" y="${205 - (n / max) * 130}" width="8" height="${(n / max) * 130 + 5}" fill="${n === max ? '#ffc91f' : '#1433c4'}"/>`).join('')}`, true, 'none'));
  out.push(panel('#f1f3fa', `The busy patch: ${s.busy.n} transactions around ${day(s.busy.from, m)}.`, `${[[60, 150], [320, 60], [340, 150], [70, 60], [200, 25]].map(([x, y], i) => `<g class="float" style="animation-delay:${-i * 0.7}s"><rect x="${x - 20}" y="${y - 14}" width="40" height="28" fill="#ffffff" stroke="#0d1b6b" stroke-width="5" transform="rotate(${x % 40 - 20} ${x} ${y})"/></g>`).join('')}${guy(200, 120, 1.15, 'up')}`));
  out.push(panel('#0d1b6b', s.quiet ? `Then silence. Nothing from ${day(s.quiet.from, m)} to ${day(s.quiet.to, m)}.` : 'No long naps. Not one quiet stretch.', `<circle cx="320" cy="50" r="30" fill="#ffffff"/><circle cx="334" cy="42" r="26" fill="#0d1b6b"/><path d="M0 178h400v32H0z" fill="#1433c4"/><path class="zz" d="M225 60h26l-26 28h26M270 20h36l-36 38h36" stroke="#8ea2f5" stroke-width="8" fill="none"/>${guy(170, 118, 1, s.quiet ? 'zz' : 'up', '#8ea2f5')}`));
  out.push(panel('#e3e9ff', `Most ETH in hand: ${count(s.rich.eth)}, in ${day(s.rich.at, m)}. Today: ${count(s.now)}.`, `<path class="grow slow" d="M250 205V${205 - 140}h50v140zM320 205v-${Math.max(4, (140 * s.now) / (s.rich.eth || 1))}h50v${Math.max(4, (140 * s.now) / (s.rich.eth || 1))}z" fill="#ffffff" stroke="#0d1b6b" stroke-width="5"/>${guy(120, 128, 1.1, s.now < s.rich.eth / 2 ? 'sad' : 'up')}`));
  if (p) out.push(`<div class="panel" style="grid-column:1/-1;min-height:0;background:#fff"><p style="font:700 clamp(20px,3vw,30px)/1.2 var(--sans);background:none">The end, for now: ${money(p.paper)} on paper, ${money(p.real)} for real.</p></div>`);
  return `<div class="comic">${out.join('')}</div><p>Drawn from ${s.steps.length} moments between the first transaction and now, so short bursts and naps may hide between frames.</p>`;
}
const busy = (t) => `<div class="busy">${DRIP}<p>${e(t)}…</p></div>`;
function walletPage(a, mine) {
  if (!a) { main.innerHTML = `<section class="band page"><div class="in stack"><h1>Turn out your pockets</h1><p>Any wallet on Ink. We only look, so there’s nothing to connect or sign.</p>${askForm()}${S.me ? `<p><a class="btn" href="#/wallet/${S.me}">Check my wallet</a></p>` : ''}</div></section>`; return wireAsk(); }
  main.innerHTML = `<section class="band page"><div class="in stack"><h1>${cut(a)}</h1><div id="pock" class="stack">${busy('Turning out the pockets')}</div></div></section><section class="band soft"><div class="in stack"><h2>The story so far</h2><div id="comic" class="stack">${busy('Reading its history on Ink')}</div></div></section>`;
  let p, s; const draw = () => { if (s?.steps && mine()) { $('#comic').innerHTML = comic(s, p); reveal(); } };
  K.pockets(a, (t) => { if (mine()) tell($('#pock p'), t + '…'); }).then((r) => {
    if (!mine()) return; p = r;
    $('#pock').innerHTML = `<div class="sum"><div>On paper<b class="${r.real < r.paper * 0.9 ? 'strike' : ''}">${money(r.paper)}</b></div><div>Would really fetch<b id="real">${money(r.real)}</b></div></div>
    <table class="deal"><thead><tr><th>Coin</th><th>On paper</th><th>Would fetch</th></tr></thead><tbody><tr><td>ETH</td><td>${money(r.eth)}</td><td>${money(r.eth)}</td></tr>${r.items.map((x) => `<tr><td><a href="#/coin/${x.coin.address}">${e(x.coin.symbol)}</a></td><td>${x.busy ? 'Try later' : x.blind ? 'Can’t say' : x.paper == null ? 'No price' : money(x.paper)}</td><td>${x.busy ? 'Try later' : x.blind ? 'Can’t say' : x.real == null ? 'No offer' : money(x.real)}</td></tr>`).join('')}</tbody></table>
    <p>We looked for the ${r.checked} coins that trade most on Ink, plus ETH. Each is priced as if sold on its own.</p>`; roll($('#real'), 0, r.real, { wait: 250 }); $$('.deal tbody tr').forEach((x, i) => { x.style.animationDelay = `${Math.min(i, 14) * 0.05}s`; }); draw();
  }).catch((x) => { if (mine()) $('#pock').innerHTML = `<p>${e(plain(x))}</p>`; });
  K.story(a).then((r) => { if (!mine()) return; s = r; if (r.steps) draw(); else $('#comic').innerHTML = `<p>${r.partial ? 'This wallet’s early history isn’t available right now.' : 'This wallet has never sent a transaction on Ink, so there’s no story yet.'}</p>`; }).catch((x) => { if (mine()) $('#comic').innerHTML = `<p>${e(plain(x))}</p>`; });
}

// ---------- play money
const START = 10000, KEY = 'pawnky-play';
const monday = (t = new Date()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
function book() {
  let b; try { b = JSON.parse(localStorage.getItem(KEY)); } catch { /* start fresh */ }
  if (!b) b = { week: monday(), cash: START, pos: {}, log: [], past: [], worth: START };
  if (b.week !== monday()) { b.past.unshift({ week: b.week, worth: b.worth }); b = { week: monday(), cash: START, pos: {}, log: [], past: b.past.slice(0, 12), worth: START }; }
  return b;
}
const keep = (b) => { try { localStorage.setItem(KEY, JSON.stringify(b)); } catch { toast('This browser won’t let us save your ledger.'); } };
async function practice(a, mine) {
  main.innerHTML = `<section class="band page"><div class="in stack"><h1>Play money, real prices</h1><div class="sum" id="worth"></div><div class="play"><form class="trade" id="play"><h3>Buy something</h3><div><label for="pick">Coin</label><select id="pick"></select></div><div><label for="cash">Dollars to spend</label><input id="cash" inputmode="decimal" value="500" autocomplete="off"></div><button class="btn">Buy with play money</button><p role="status" id="fill">Fills use live Ink pools, so thin coins cost you just like they would for real.</p></form><div class="stack"><h2>Your ledger</h2><div id="led"></div></div></div></div></section>`;
  const d = await K.coinBook(), sel = $('#pick'), fill = $('#fill'); if (!mine()) return;
  let list = d.coins.filter((c) => c.address !== C.ADDR.weth && !/usd/i.test(c.symbol));
  if (a && !list.some((c) => c.address === a)) { const [c] = await C.readCoins([a]).catch(() => []); if (!mine()) return; if (c) list = [c, ...list]; }
  sel.innerHTML = list.map((c) => `<option value="${c.address}" ${c.address === a ? 'selected' : ''}>${e(c.symbol)} · ${e(c.name.slice(0, 28))}</option>`).join('');
  let was = null, fresh = null;
  const cache = {}, routesOf = async (c) => (cache[c.address] ??= await K.price(c));
  const sellValue = async (x) => { const p = await routesOf(x); if (!p.routes.length) return 0; return (await K.worth(p.routes, x.address, [BigInt(x.amt)], (await K.eth()).usd))[0]; };
  const coinOf = (x) => ({ ...x, supply: BigInt(x.supply) });
  async function draw() {
    const b = book(), pos = Object.values(b.pos);
    const paint = (vals) => {
      const total = b.cash + (vals ? vals.reduce((s, v) => s + (v ?? 0), 0) : pos.reduce((s, x) => s + x.cost, 0)), diff = total - START;
      if (vals && !vals.includes(null)) { const n = book(); if (n.log.length === b.log.length) { n.worth = total; keep(n); } }
      $('#worth').innerHTML = `<div>${vals ? 'If you sold up now' : 'Working it out'}<b>${money(total)}</b></div><div>This week<b>${diff < 0 ? '−' : '+'}${money(Math.abs(diff))}</b></div><div>Cash<b>${money(b.cash)}</b></div>`;
      const now = [total, diff, b.cash], sign = (x) => (x < 0 ? '−' : '+') + money(Math.abs(x));
      if (was) $$('#worth b').forEach((x, i) => roll(x, was[i], now[i], { len: 700, show: i === 1 ? sign : money }));
      was = now;
      $('#led').innerHTML = (pos.length ? `<table><thead><tr><th>Coin</th><th>Paid</th><th>Would fetch</th><th></th></tr></thead><tbody>${pos.map((x, i) => `<tr class="${x.address === fresh ? 'fresh' : ''}"><td>${e(x.symbol)}</td><td>${money(x.cost)}</td><td>${vals ? money(vals[i]) : '…'}</td><td><button data-sell="${x.address}">Sell</button></td></tr>`).join('')}</tbody></table>` : '<p>Nothing on the books yet. Buy a coin and it shows up here with what it would fetch right now.</p>')
        + (b.past.length ? `<h3 style="margin-top:28px">Past weeks</h3><table><tbody>${b.past.map((w) => `<tr><td>Week of ${day(w.week)}</td><td>${money(w.worth)}</td></tr>`).join('')}</tbody></table>` : '') + '<p style="margin-top:18px">Kept in this browser only. A fresh $10,000 lands every Monday.</p>';
      fresh = null;
      $$('[data-sell]').forEach((t) => { t.onclick = async () => {
        t.disabled = true; t.closest('tr').classList.add('going'); const x = b.pos[t.dataset.sell];
        try { const v = await sellValue(coinOf(x)); const n = book(); if (!n.pos[x.address]) return; n.cash += v; delete n.pos[x.address]; n.log.push([Date.now(), 'sell', x.symbol, v]); keep(n); if (mine()) { tell(fill, `Sold ${x.symbol} for ${money(v)}. You paid ${money(x.cost)}.`); draw(); } }
        catch (y) { toast(plain(y)); t.disabled = false; t.closest('tr')?.classList.remove('going'); }
      }; });
    };
    paint(null);
    const vals = await Promise.all(pos.map((x) => sellValue(coinOf(x)).catch(() => null)));
    if (mine() && book().log.length === b.log.length) paint(vals);
  }
  let sure = '';
  const calm = () => { sure = ''; guard($('#play .btn'), null, 'Buy with play money'); };
  sel.onchange = calm; $('#cash').oninput = calm;
  draw();
  $('#play').onsubmit = async (ev) => {
    ev.preventDefault(); const usd = Number($('#cash').value), c = list.find((x) => x.address === sel.value), btn = $('#play .btn');
    if (!(usd > 0)) { replay($('#cash'), 'no'); tell(fill, 'Type an amount above zero.'); return; }
    if (usd > book().cash) { replay($('#cash'), 'no'); tell(fill, `You only have ${money(book().cash)} in play money.`); return; }
    btn.disabled = true; fill.textContent = 'Asking the pools…';
    try {
      const p = await routesOf(c), q = p.routes.length ? await C.quoteBuys(p.routes, K.wei(usd, p.eth)) : [], top = q.reduce((m, r) => (r.out > (m?.out ?? 0n) ? r : m), null), got = top?.out ?? 0n, key = `${c.address} ${usd}`;
      if (!got) { fill.textContent = 'No pool here would fill that. Try another coin or a smaller amount.'; return; }
      if (sure !== key) {
        const v = await K.buyCheck(top.route, c.address, K.wei(usd, p.eth), got); if (!mine()) return;
        if (Number($('#cash').value) !== usd || sel.value !== c.address) { calm(); fill.textContent = 'You changed the order. Press buy again.'; return; }
        if (v.level !== 'ok') { sure = v.level === 'warn' ? key : ''; fill.textContent = ''; guard(btn, v, v.level === 'warn' ? 'Buy anyway' : 'Buy with play money'); return; }
      }
      calm();
      const b = book(), x = b.pos[c.address]; b.cash -= usd; b.pos[c.address] = { address: c.address, symbol: c.symbol, name: c.name, decimals: c.decimals, supply: String(c.supply), amt: String(BigInt(x?.amt || 0) + got), cost: (x?.cost || 0) + usd };
      b.log.push([Date.now(), 'buy', c.symbol, usd]); keep(b); if (mine()) { fresh = c.address; tell(fill, `Bought ${count(K.units(got, c.decimals))} ${c.symbol} at ${small(usd / K.units(got, c.decimals))} each.`); draw(); }
    } catch (x) { fill.textContent = plain(x); } finally { btn.disabled = false; }
  };
}

// ---------- the window
function windowPage(d, mine) {
  const midnight = (n) => { const t = new Date(); t.setUTCHours(0, 0, 0, 0); return t.getTime() - n * 864e5; }, iso = (t) => new Date(t).toISOString().slice(0, 10);
  const when = d ? Date.parse(d + 'T00:00:00Z') : 0, past = when && when <= midnight(1);
  main.innerHTML = `<section class="band page"><div class="in stack"><h1>${past ? day(when, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : 'The window, right now'}</h1><p>${past ? 'Twelve seconds of trades from every hour of that day. Same day, same picture, for everyone.' : 'Every disc is a pool on Ink. Every trade makes it grow. Nobody decides how it ends up.'}</p>
  <div class="chips"><button data-d="" aria-pressed="${!past}">Live</button>${[1, 2, 3, 4, 5, 6].map((n) => `<button data-d="${iso(midnight(n))}" aria-pressed="${iso(midnight(n)) === d}">${day(midnight(n), { day: 'numeric', month: 'short', timeZone: 'UTC' })}</button>`).join('')}</div>
  <div class="frame"><canvas id="art" role="img" aria-label="Artwork made of concentric discs, one for each trading pool"></canvas></div><div class="acts"><button class="btn" id="save">Save the picture</button></div><p id="n" role="status" class="${past ? '' : 'live'}">Mixing the paint…</p></div></section>`;
  $$('[data-d]').forEach((b) => { b.onclick = () => { location.hash = '#/window' + (b.dataset.d ? '/' + b.dataset.d : ''); }; });
  const w = new Window($('#art')), note = () => { if (mine()) $('#n').textContent = `${w.trades.toLocaleString('en')} trades across ${w.pools.size.toLocaleString('en')} pools`; };
  if (past) pastDay(w, when, note, mine).then(() => { if (mine() && !w.trades) $('#n').textContent = 'We couldn’t load that day. Try again in a minute.'; }).catch((x) => { if (mine()) $('#n').textContent = plain(x); }); else live(w, note, mine);
  $('#save').onclick = () => $('#art').toBlob((b) => give(b, `pawnky-window-${d || iso(Date.now())}.png`, 'Trades on Ink, painted'));
}

// ---------- getting around
/** Slide the ink drop in the bottom menu to the page you're on. */
function slideDock() {
  const d = $('.dock'), on = $('[aria-current]', d); d.classList.toggle('none', !on); if (!on) return;
  d.style.setProperty('--x', `${on.offsetLeft}px`); d.style.setProperty('--w', `${on.offsetWidth}px`);
}
new ResizeObserver(slideDock).observe($('.dock'));
function route() {
  const me = ++visit, mine = () => me === visit, [, page = '', arg = ''] = location.hash.split('/'), a = C.isAddr(arg) ? arg.toLowerCase() : null;
  $$('nav a').forEach((x) => { const on = x.getAttribute('href') === `#/${page === 'coin' ? '' : page}`; if (on) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
  slideDock();
  document.title = { wallet: 'Pockets · Pawnky', practice: 'Play money · Pawnky', window: 'The window · Pawnky', coin: 'Coin check · Pawnky', buy: 'Buy $PAWNKY · Pawnky' }[page] || 'Pawnky: what your coins would really fetch';
  if (page === 'coin' && a) coinPage(a, mine); else if (page === 'buy') buyPage(mine); else if (page === 'wallet') walletPage(a, mine); else if (page === 'practice') practice(a, mine).catch((x) => toast(plain(x))); else if (page === 'window') windowPage(/^\d{4}-\d\d-\d\d$/.test(arg) ? arg : '', mine); else home(mine);
  reveal(); replay(main, 'enter');
}
addEventListener('hashchange', () => { route(); scrollTo(0, 0); main.focus({ preventScroll: true }); });
const wal = $('#connect'), label = () => { wal.textContent = S.me ? cut(S.me) : 'Connect wallet'; };
wal.onclick = async () => { try { if (S.me) location.hash = `#/wallet/${S.me}`; else await S.connect(); } catch (x) { toast(plain(x)); } };
addEventListener('wallet', label);
const head = $('header'), lift = () => head.classList.toggle('up', scrollY > 8);
addEventListener('scroll', lift, { passive: true }); lift();
route();
if ($('#copyca')) $('#copyca').onclick = async (ev) => {
  const b = ev.currentTarget;
  try { await navigator.clipboard.writeText($('#ca').textContent); b.textContent = 'Copied'; }
  catch { getSelection().selectAllChildren($('#ca')); b.textContent = 'Selected'; }
  setTimeout(() => { b.textContent = 'Copy'; }, 2000);
};
