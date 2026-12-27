// Real swaps from the visitor's own wallet. Pawnky never holds funds or keys.
import * as C from './chain.js';
export let me = null;
const eth = () => window.ethereum;
export async function connect() {
  if (!eth()) throw new Error('No wallet found. Open this page in your wallet’s browser, or add a wallet extension.');
  [me] = await eth().request({ method: 'eth_requestAccounts' });
  me = me.toLowerCase();
  eth().on?.('accountsChanged', (a) => { me = a[0]?.toLowerCase() || null; dispatchEvent(new Event('wallet')); });
  dispatchEvent(new Event('wallet'));
  return me;
}
async function onInk() {
  const chainId = C.hex(C.CHAIN_ID);
  if (await eth().request({ method: 'eth_chainId' }) === chainId) return;
  try { await eth().request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] }); }
  catch (e) { if (e.code !== 4902) throw e; await eth().request({ method: 'wallet_addEthereumChain', params: [{ chainId, chainName: 'Ink', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: ['https://rpc-gel.inkonchain.com'], blockExplorerUrls: [C.EXPLORER] }] }); }
  if (await eth().request({ method: 'eth_chainId' }) !== chainId) throw new Error('Switch your wallet to Ink first.');
}
/** Price a swap and rehearse the exact transactions from this wallet. Throws if any step would fail. */
export async function prepare(coin, routes, side, amount, slip = 0.01) {
  routes = routes.filter((r) => r.kind !== 'v2');
  const rows = side === 'buy' ? await C.quoteBuys(routes, amount) : (await C.quoteSells(routes, coin.address, [amount])).map((r) => ({ route: r.route, out: r.out[0] }));
  const top = rows.reduce((a, b) => (!a || b.out > a.out ? b : a), null);
  if (!top?.out) throw new Error('No pool here can fill that right now.');
  const min = (top.out * BigInt(Math.round((1 - slip) * 10000))) / 10000n;
  const txs = side === 'buy' ? C.buyTxs(top.route, coin.address, me, amount, min) : C.sellTxs(top.route, coin.address, me, amount, min, await C.allowed(top.route, coin.address, me));
  const [calls] = await C.simulate([txs], me);
  if (!calls.every((c) => BigInt(c.status) === 1n)) throw new Error('We rehearsed this swap and it failed, so we stopped. Check your balance and leave some ETH for gas.');
  return { txs, out: top.out, min, route: top.route };
}
export async function send(txs, say) {
  await onInk();
  let hash;
  for (const [i, t] of txs.entries()) {
    say(txs.length > 1 ? `Confirm step ${i + 1} of ${txs.length} in your wallet` : 'Confirm in your wallet');
    hash = await eth().request({ method: 'eth_sendTransaction', params: [{ from: me, ...t }] });
    say('Waiting for Ink');
    let r; for (let k = 0; k < 60 && !r; k++) { await new Promise((f) => setTimeout(f, 1000)); r = await C.rpc('eth_getTransactionReceipt', [hash]).catch(() => null); }
    if (!r) throw new Error('Ink hasn’t confirmed it yet. Check your wallet before trying again.');
    if (BigInt(r.status) !== 1n) throw new Error('Ink turned that step down. Nothing was swapped.');
  }
  return hash;
}
