// Draws the receipt as a picture people can post.
const fit = (g, s, w) => { while (s.length > 3 && g.measureText(s).width > w) s = s.slice(0, -2) + '…'; return s; };
export async function receiptImage(r, money) {
  await Promise.all(['60px Bowlby', '500 30px Mono', '700 30px Mono'].map((f) => document.fonts.load(f)));
  const c = document.createElement('canvas'), W = c.width = 1080, H = c.height = 1350, g = c.getContext('2d');
  g.fillStyle = '#1433c4'; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 180) { g.fillStyle = '#f23d1f'; g.fillRect(x, 0, 90, 90); g.beginPath(); g.arc(x + 45, 90, 45, 0, 7); g.fill(); g.fillStyle = '#fff8e6'; g.fillRect(x + 90, 0, 90, 90); g.beginPath(); g.arc(x + 135, 90, 45, 0, 7); g.fill(); }
  g.fillStyle = '#fffdf6'; g.beginPath(); g.moveTo(140, 190); g.lineTo(940, 190); g.lineTo(940, 1170); for (let x = 940; x > 140; x -= 40) { g.lineTo(x - 20, 1195); g.lineTo(x - 40, 1170); } g.fill();
  g.fillStyle = '#0d1b6b'; g.font = '62px Bowlby'; g.fillText(fit(g, r.coin.symbol, 700), 195, 290);
  g.font = '500 28px Mono'; g.fillText(fit(g, r.coin.name, 690), 195, 338);
  const line = (y) => { g.setLineDash([10, 9]); g.strokeStyle = '#0d1b6b77'; g.lineWidth = 3; g.beginPath(); g.moveTo(195, y); g.lineTo(885, y); g.stroke(); };
  const row = (y, a, b) => { g.font = '500 31px Mono'; g.textAlign = 'left'; g.fillText(a, 195, y); g.font = '700 31px Mono'; g.textAlign = 'right'; g.fillText(b, 885, y); g.textAlign = 'left'; };
  line(380); row(440, 'On paper', money(r.paper)); row(492, 'Test: $25 in', r.test.sold ? money(r.test.backUsd) + ' back' : 'stuck'); row(544, 'Grade', r.report.letter); line(585);
  g.font = '500 31px Mono'; g.fillText('Would really fetch', 195, 645); g.font = '128px Bowlby'; g.fillText(money(r.real), 188, 785, 700);
  g.setLineDash([]); const ok = r.stamp === 'Good as cash'; g.save(); g.translate(540, 955); g.rotate(-0.1); g.font = '66px Bowlby'; const w = g.measureText(r.stamp).width; g.strokeStyle = g.fillStyle = ok ? '#0b6b3a' : '#f23d1f'; g.lineWidth = 11; g.beginPath(); g.roundRect(-w / 2 - 34, -72, w + 68, 116, 20); g.stroke(); g.textAlign = 'center'; g.fillText(r.stamp, 0, 12); g.restore();
  g.fillStyle = '#0d1b6b'; g.font = '500 24px Mono'; g.fillText(`Ink block ${r.block}`, 195, 1120);
  g.fillStyle = '#ffc91f'; g.font = '54px Bowlby'; g.fillText('Pawnky', 140, 1290); g.fillStyle = '#fff'; g.font = '500 28px Mono'; g.textAlign = 'right'; g.fillText('What would yours fetch?', 940, 1284);
  return new Promise((f) => c.toBlob(f, 'image/png'));
}
export async function give(blob, name, text) {
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { return await navigator.share({ files: [file], text }); } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
