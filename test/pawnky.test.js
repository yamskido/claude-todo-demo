import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../public/js/chain.js';
import { buyVerdict, grade, wei } from '../public/js/check.js';

const coin = '0x05cf7fd68d07bfe5157b19d899e2efdf3ab11c63', who = '0x00000000000000000000000000000000c0ffee11';
const good = { test: { sold: true, bought: true, inUsd: 25, backUsd: 24.5 }, depth: 0.01, days: 400, owner: null, launcher: { share: 0 } };

test('a coin that cannot be sold always fails', () => assert.equal(grade({ ...good, test: { sold: false, bought: true } }).letter, 'F'));
test('a healthy coin gets an A', () => assert.equal(grade(good).letter, 'A'));
test('a coin that barely sells never beats a D', () => assert.equal(grade({ ...good, depth: 0.9 }).letter, 'D'));
test('V2 maths takes the 0.3% fee and never drains the pool', () => {
  assert.equal(C.v2Out(1000n, 1000000n, 1000000n), 996n);
  assert.ok(C.v2Out(10n ** 30n, 1000n, 1000n) < 1000n);
  assert.equal(C.v2Out(0n, 1n, 1n), 0n);
});
test('dollars turn into wei', () => assert.equal(wei(25, 2500), 10n ** 16n));
test('approvals are for the exact amount, never unlimited', () => {
  const routes = [{ kind: 'v3', hops: [C.ADDR.weth, 3000, coin] }, { kind: 'v4', keys: [{ currency0: C.ZERO, currency1: coin, fee: 3000, tickSpacing: 60, hooks: C.ZERO }] }];
  for (const r of routes) { const [approve] = C.sellTxs(r, coin, who, 12345n, 1n); assert.equal(approve.to, coin); assert.equal(BigInt('0x' + approve.data.slice(-64)), 12345n); }
});
test('a busy server is never mistaken for a coin that cannot be sold', () => {
  assert.equal(C.isAnswer({ result: '0x' }), true);
  assert.equal(C.isAnswer({ error: { code: 3, message: 'execution reverted' } }), true);
  assert.equal(C.isAnswer({ error: { code: -32005, message: 'rate limit exceeded' } }), false);
  assert.equal(C.isAnswer({ error: { code: -32603, message: 'EVM error: InvalidFEOpcode' } }), true);
  assert.equal(C.isAnswer(undefined), false);
});
test('a standing approval is never asked for twice', () => {
  const r = { kind: 'v4', keys: [{ currency0: C.ZERO, currency1: coin, fee: 3000, tickSpacing: 60, hooks: C.ZERO }] };
  assert.equal(C.sellTxs(r, coin, who, 5n, 0n, 0n).length, 3);
  assert.equal(C.sellTxs(r, coin, who, 5n, 0n, 2n ** 256n - 1n).length, 2);
});

test('a coin that cannot be sold back stops the buy', () => assert.equal(buyVerdict({ sold: false, kept: 0, over: 0 }).level, 'stop'));
test('an ordinary buy passes without a warning', () => assert.equal(buyVerdict({ sold: true, kept: 0.96, over: 0.01 }).level, 'ok'));
test('a buy too big for the pool warns, even if it sells straight back', () => assert.equal(buyVerdict({ sold: true, kept: 0.98, over: 0.27 }).level, 'warn'));
test('a buy with heavy fees warns', () => assert.equal(buyVerdict({ sold: true, kept: 0.8, over: 0 }).level, 'warn'));
test('a check we could not finish never passes as safe', () => assert.equal(buyVerdict({ sold: null, kept: 0, over: 0 }).level, 'warn'));
