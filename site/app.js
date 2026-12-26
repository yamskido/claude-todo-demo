{
const $=i=>document.getElementById(i);
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};

/* ---------- pages ---------- */
const pages=[...document.querySelectorAll('[data-page]')];
const alias={limits:'about',top:'home'};
const names={check:'Payment check',lookup:'Token lookup',promises:'Promises',guides:'Guides',token:'Our token',about:'About',privacy:'Privacy'};
let first=true;
const route=()=>{
  let h=location.hash.slice(1);h=alias[h]||h;
  if(!pages.some(p=>p.dataset.page===h))h='home';
  pages.forEach(p=>p.hidden=p.dataset.page!==h);
  document.querySelectorAll('#nav a').forEach(a=>a.hash==='#'+h?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  document.title=names[h]?names[h]+' | Inqavo':'Inqavo welcome site';
  menu(false);
  if(!first){scrollTo(0,0);pages.find(p=>!p.hidden).querySelector('h1').focus({preventScroll:true})}
  first=false};
const menu=on=>{$('nav').classList.toggle('on',on);$('menu').setAttribute('aria-expanded',on)};
$('menu').addEventListener('click',()=>menu(!$('nav').classList.contains('on')));
$('nav').addEventListener('click',()=>menu(false));
addEventListener('hashchange',route);

/* ---------- payment check ---------- */
const {isAddr,typo,decimal:amt}=window.Inqavo;
const good='0x4F1cA92b7d03E86b51Af29c4D07e3b96F8a26E15',fake='0x4F1c2ea1D01Caa6CfA804a8c7dB7c68BC70C6E15';
const split=a=>[a.slice(0,6),...a.slice(6).match(/.{1,4}/g)];
const diff=(box,a,ref)=>{const r=split(ref);box.replaceChildren(...split(a).map((t,i)=>el(t.toLowerCase()===r[i].toLowerCase()?'i':'mark','',t)))};
diff($('h0'),good,good);diff($('h1'),fake,good);
const samples=[[good,'0.25',fake,'0.25'],[good,'0.25',good,'2.50'],[good,'0.25',good,'0.25'],['','','','']];
const ids=['a0','m0','a1','m1'];
const compare=()=>{
  const [a,m,b,n]=ids.map(i=>$(i).value.trim()),x=amt(m),y=amt(n);let v,w,ok=false;$('df').replaceChildren();
  if(!a||!m||!b||!n){v='Fill in both sides';w='Add the address and amount from your order and from your wallet.'}
  else if(!isAddr(a)||!isAddr(b)){v='Check the address';w=`The address ${isAddr(a)?'your wallet shows':'you agreed to'} isn’t complete. It should start with 0x and have 42 characters.`}
  else if(typo(a)||typo(b)){v='This address has a typo';w=`The capital letters in the address ${typo(a)?'you agreed to':'your wallet shows'} don’t match the rest of it. Copy it again from the source.`}
  else if(x===null||y===null){v='Check the amount';w='Use numbers only, with a dot for decimals, such as 0.25.'}
  else{const da=a.toLowerCase()!==b.toLowerCase(),dm=x!==y;
    if(da)diff($('df'),b,a);
    if(da&&dm){v='Stop. The address and amount are different.';w='Your wallet would pay someone else, and a different amount.'}
    else if(da){v='Stop. The address is different.';w='Your wallet would pay a different address. The parts that changed are marked.'}
    else if(dm){v='Stop. The amount is different.';w=`You agreed to ${m}, but your wallet shows ${n}.`}
    else{ok=true;v='The address and amount match';w='Both sides are the same. This doesn’t tell you whether the person you’re paying is honest.'}}
  $('v').textContent=v;$('w').textContent=w;$('df').hidden=!$('df').children.length;$('out').classList.toggle('off',!ok);
  $('cr').hidden=!(a&&b&&m&&n);$('cr').textContent='Copy result';
  const now=ids.map(i=>$(i).value);samples.forEach((s,i)=>$('c'+i).setAttribute('aria-pressed',s.every((t,j)=>t===now[j])))};
const fill=s=>{ids.forEach((i,j)=>$(i).value=s[j]);compare()};
samples.forEach((s,i)=>$('c'+i).addEventListener('click',()=>{fill(s);if(i===3)$('a0').focus()}));
ids.forEach(i=>$(i).addEventListener('input',compare));
$('cr').addEventListener('click',async()=>{const [a,m,b,n]=ids.map(i=>$(i).value.trim());
  try{await navigator.clipboard.writeText(`Inqavo payment check: ${$('v').textContent}\nAgreed: ${m} to ${a}\nWallet: ${n} to ${b}`);$('cr').textContent='Copied'}catch{$('cr').textContent='Copying is blocked here'}});

/* ---------- sample promise records ---------- */
const icon={
  Kept:'<circle cx="9" cy="9" r="9" fill="#0B1026"/><path d="M5 9.3l2.8 2.8L13 6.6" fill="none" stroke="#F6F3EC" stroke-width="2"/>',
  Pending:'<circle cx="9" cy="9" r="8" fill="none" stroke="#0B1026" stroke-width="2"/><path d="M9 1a8 8 0 0 1 0 16z" fill="#0B1026"/>',
  Broken:'<circle cx="9" cy="9" r="9" fill="#FF5A36"/><path d="M5.8 5.8l6.4 6.4M12.2 5.8l-6.4 6.4" stroke="#0B1026" stroke-width="2"/>'};
const records=[
  ['Harbor',[['Creator holds 2% or less','Kept','The creator’s wallet holds 1.4% of supply.'],['Liquidity locked for 180 days','Pending','Day 64 of 180. Still locked.',36],['10% of fees burned each week','Broken','No burn was found for week nine.']]],
  ['Lantern',[['No new tokens after launch','Kept','Minting was switched off on launch day.'],['Team tokens locked for 90 days','Kept','The lock ran its full 90 days.'],['Liquidity locked for one year','Pending','Day 219 of 365. Still locked.',60]]],
  ['Tidewell',[['Creator won’t sell for 30 days','Broken','The creator’s wallet sold on day 12.'],['Supply stays at 1 billion','Kept','Supply is still 1 billion.']]],
  ['Copperleaf',[['5% of supply sent to holders','Pending','2% sent so far.',40],['Creator holds 3% or less','Kept','The creator’s wallet holds 2.2% of supply.']]]];
/* records are fixed text written above, so building them as HTML is safe */
const card=([n,ps])=>`<article class="rec"><header><b>${n} token</b><span>Example</span></header><ul>${ps.map(([t,s,d,b])=>`<li><h3>${t}</h3><span class="st"><svg viewBox="0 0 18 18" aria-hidden="true">${icon[s]}</svg>${s}</span>${b?`<div class="bar"><i style="width:${b}%"></i></div>`:''}<p>${d}</p></li>`).join('')}</ul></article>`;
$('one').innerHTML=card(records[0]);
const kinds=['All','Kept','Pending','Broken'];
$('filter').innerHTML=kinds.map(k=>`<button type="button" id="f-${k}">${k}</button>`).join('');
const filter=k=>{
  $('recs').innerHTML=records.map(([n,p])=>[n,p.filter(x=>k==='All'||x[1]===k)]).filter(r=>r[1].length).map(card).join('');
  kinds.forEach(x=>$('f-'+x).setAttribute('aria-pressed',x===k))};
kinds.forEach(k=>$('f-'+k).addEventListener('click',()=>filter(k)));filter('All');

/* ---------- wallet: reads address, network and balance only ---------- */
const INK='0xdef1';
const chain={chainId:INK,chainName:'Ink',nativeCurrency:{name:'Ether',symbol:'ETH',decimals:18},rpcUrls:['https://rpc-gel.inkonchain.com'],blockExplorerUrls:['https://explorer.inkonchain.com']};
const found=new Map();let W=null,acct=null,turn=0;
const short=a=>a.slice(0,6)+'…'+a.slice(-4);
const say=t=>$('msg').textContent=t;
const why=e=>e?.code===4001?'You cancelled the request in your wallet.':e?.code===-32002?'A request is already open. Check your wallet.':'Your wallet couldn’t complete that. Try again.';
const eth=h=>{const w=BigInt(h),f=(w%10n**18n).toString().padStart(18,'0').slice(0,5).replace(/0+$/,'');
  if(w>0n&&w<10n**13n)return 'Less than 0.00001 ETH';return (w/10n**18n)+(f?'.'+f:'')+' ETH'};
const list=()=>{
  const all=[...found.values()];if(!all.length&&window.ethereum)all.push({info:{name:'Browser wallet'},provider:window.ethereum});
  $('none').hidden=all.length>0;
  $('list').replaceChildren(...all.map(d=>{const b=el('button');b.type='button';
    if(/^data:image\//.test(d.info.icon||'')){const i=el('img');i.src=d.info.icon;i.alt='';b.append(i)}
    b.append(el('span','',d.info.name));b.addEventListener('click',()=>connect(d.provider));return b}))};
const draw=async()=>{
  const t=++turn;$('off').hidden=!!acct;$('on').hidden=!acct;$('dt').textContent=acct?'Your wallet':'Connect wallet';
  $('wal').textContent=acct?short(acct):'Connect wallet';
  if(!acct)return list();
  $('wa').textContent=short(acct);$('wn').textContent=$('wb').textContent='Checking…';$('sw').hidden=true;
  try{const id=await W.request({method:'eth_chainId'}),bal=await W.request({method:'eth_getBalance',params:[acct,'latest']});
    if(t!==turn)return;
    const on=parseInt(id,16)===parseInt(INK,16);$('wn').textContent=on?'Ink':'Not on Ink';$('sw').hidden=on;
    /* other networks may use a different coin, so only show ETH on Ink */
    $('wb').textContent=on?eth(bal):'Switch to Ink to see'}
  catch{if(t===turn){$('wn').textContent=$('wb').textContent='Unavailable'}}};
const onAcc=a=>{acct=a[0]||null;say('');draw()},onChain=()=>draw();
const drop=()=>{W?.removeListener?.('accountsChanged',onAcc);W?.removeListener?.('chainChanged',onChain);W=null;acct=null};
const connect=async p=>{say('Approve the connection in your wallet.');
  try{const a=await p.request({method:'eth_requestAccounts'});if(!a?.[0])throw 0;
    drop();W=p;acct=a[0];p.on?.('accountsChanged',onAcc);p.on?.('chainChanged',onChain);say('');draw()}
  catch(e){say(why(e))}};
addEventListener('eip6963:announceProvider',e=>{const d=e.detail;if(d?.info?.uuid&&d.provider){found.set(d.info.uuid,d);if(!acct)list()}});
dispatchEvent(new Event('eip6963:requestProvider'));
$('wal').addEventListener('click',()=>{say('');dispatchEvent(new Event('eip6963:requestProvider'));draw();$('dlg').showModal()});
$('shut').addEventListener('click',()=>$('dlg').close());
$('dlg').addEventListener('click',e=>{if(e.target===$('dlg'))$('dlg').close()});
$('bye').addEventListener('click',()=>{drop();draw();say('Disconnected from this page.')});
$('cp').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(acct);say('Address copied.')}catch{say(acct)}});
$('sw').addEventListener('click',async()=>{const p=W;say('Approve the switch in your wallet.');
  try{await p.request({method:'wallet_switchEthereumChain',params:[{chainId:INK}]});say('');draw()}
  catch(e){if((e?.code??0)===4902||e?.data?.originalError?.code===4902){try{await p.request({method:'wallet_addEthereumChain',params:[chain]});say('');draw()}catch(x){say(why(x))}}else say(why(e))}});

/* ---------- start ---------- */
const hot=window.claude?.hot;
hot?.snapshot?.(()=>({f:ids.map(i=>$(i).value),k:window.Inqavo.keep.get()}));
const start=d=>{fill(Array.isArray(d?.f)?d.f:samples[0]);if(d?.k)window.Inqavo.keep.set(d.k)};
fill(samples[0]);if(hot?.ready)hot.ready(start);
draw();route();
}
