{
const RPC = 'https://rpc-gel.inkonchain.com';
const EXPLORER = 'https://explorer.inkonchain.com';
const CHAIN_ID = 57073;
const form = document.getElementById('check');
const input = document.getElementById('address');
const button = form.querySelector('button');
const result = document.getElementById('result');
let run = 0;

// textContent only: explorer data is written by strangers.
function el(tag, text, props = {}) {
  const node = Object.assign(document.createElement(tag), props);
  if (text != null) node.textContent = text;
  return node;
}
function message(text) { return el('p', text, { className: 'message' }); }

async function getJSON(url, options = {}) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
async function rpc(method, params = []) {
  const data = await getJSON(RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (data.error || data.result == null) throw new Error('Bad RPC response');
  return data.result;
}

// BigInt keeps wei exact; anything below 0.000001 ETH is shown as such, not as 0.
function eth(wei) {
  const value = BigInt(wei);
  if (value === 0n) return '0 ETH';
  if (value < 10n ** 12n) return 'under 0.000001 ETH';
  const micro = value / 10n ** 12n;
  const fraction = (micro % 1000000n).toString().padStart(6, '0').replace(/0+$/, '');
  return `${(micro / 1000000n).toLocaleString('en')}${fraction ? '.' + fraction : ''} ETH`;
}
function kind(code) {
  if (code === '0x') return 'Wallet';
  if (code.startsWith('0xef0100')) return 'Smart wallet';
  return 'Contract';
}
const short = (hash) => `${hash.slice(0, 6)}…${hash.slice(-4)}`;
const link = (path, text) => el('a', text, { href: `${EXPLORER}/${path}`, target: '_blank', rel: 'noopener' });

// Contracts pay through internal transactions, so both lists are needed.
async function payments(address) {
  const base = `${EXPLORER}/api/v2/addresses/${address}`;
  const [direct, internal] = await Promise.all([
    getJSON(`${base}/transactions?filter=to`),
    getJSON(`${base}/internal-transactions?filter=to`),
  ]);
  const rows = [
    ...direct.items.filter((t) => t.status === 'ok').map((t) => ({ ...t, tx: t.hash })),
    ...internal.items.filter((t) => t.success).map((t) => ({ ...t, tx: t.transaction_hash })),
  ].filter((t) => BigInt(t.value || 0) > 0n && t.from)
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  return { rows, more: Boolean(direct.next_page_params || internal.next_page_params) };
}

function paymentSection({ rows, more }) {
  const box = el('div', null, { className: 'pays' });
  box.append(el('h2', 'Recent ETH received'));
  if (!rows.length) {
    box.append(el('p', more
      ? 'None in the newest transactions. Older ones are on the explorer.'
      : 'No ETH payments found for this address.'));
    return box;
  }
  const table = el('table');
  const head = el('tr');
  ['Amount', 'From', 'When', 'Transaction'].forEach((h) => head.append(el('th', h, { scope: 'col' })));
  table.append(head);
  rows.slice(0, 20).forEach((row) => {
    const tr = el('tr');
    const from = el('td');
    from.append(link(`address/${row.from.hash}`, short(row.from.hash)));
    const tx = el('td');
    tx.append(link(`tx/${row.tx}`, short(row.tx)));
    tr.append(el('td', eth(row.value)), from, el('td', new Date(row.timestamp).toLocaleString()), tx);
    table.append(tr);
  });
  const scroll = el('div', null, { className: 'scroll' });
  scroll.append(table);
  box.append(scroll);
  if (more || rows.length > 20) box.append(el('p', 'Only the newest payments are shown. This is not a lifetime total.', { className: 'note' }));
  return box;
}

async function check(address) {
  const id = ++run;
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) {
    button.disabled = false;
    result.replaceChildren(message('That is not an Ink address. It should start with 0x and have 40 characters after it.'));
    return;
  }
  button.disabled = true;
  result.replaceChildren(el('p', 'Reading Ink…'));
  const [chain, history] = await Promise.allSettled([
    Promise.all([rpc('eth_chainId'), rpc('eth_getBalance', [address, 'latest']), rpc('eth_getCode', [address, 'latest']), rpc('eth_blockNumber')]),
    payments(address),
  ]);
  if (id !== run) return;
  button.disabled = false;
  const output = [];
  if (chain.status === 'fulfilled' && Number(chain.value[0]) === CHAIN_ID) {
    const [, balance, code, block] = chain.value;
    const facts = el('div', null, { className: 'facts' });
    facts.append(el('h2', kind(code)));
    const list = el('dl');
    const addressCell = el('dd');
    addressCell.append(link(`address/${address}`, address));
    list.append(el('dt', 'Address'), addressCell, el('dt', 'Holds'), el('dd', eth(balance)),
      el('dt', 'Read at block'), el('dd', Number(block).toLocaleString('en')));
    facts.append(list, message('Locked giving: not checked. Solenn contracts are not live yet, so this page cannot confirm that any coin is locked to a cause.'));
    output.push(facts);
  } else {
    output.push(message('Could not read the balance from Ink. Try again in a minute.'));
  }
  output.push(history.status === 'fulfilled'
    ? paymentSection(history.value)
    : message('Could not load payments from the Ink explorer. This does not mean there are none.'));
  result.replaceChildren(...output);
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const address = input.value.trim();
  try { history.replaceState(null, '', `?address=${encodeURIComponent(address)}#proof`); } catch { /* embedded previews refuse this */ }
  check(address);
});
const initial = new URLSearchParams(location.search).get('address');
if (initial) { input.value = initial.trim(); check(input.value); }
}
