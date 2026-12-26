{
const $=i=>document.getElementById(i),Q=window.Inqavo;
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const short=a=>a.slice(0,6)+'…'+a.slice(-4);
const EXP='https://explorer.inkonchain.com/';
const slot=n=>'0x'+(BigInt('0x'+Q.keccak(n))-1n).toString(16).padStart(64,'0');
const S=[slot('eip1967.proxy.implementation'),slot('eip1967.proxy.beacon'),'0x'+Q.keccak('org.zeppelinos.proxy.implementation')];
const sel=n=>'0x'+Q.keccak(n).slice(0,8);
const F=['name()','symbol()','decimals()','totalSupply()','owner()'].map(sel);
const MINT=['mint(address,uint256)','mint(uint256)','mint(address,uint256,bytes)'].map(n=>sel(n).slice(2)),PAUSE=[sel('pause()').slice(2)];
const has=(code,list)=>list.some(x=>code.includes('63'+x)); /* 63 = PUSH4, how contracts list their functions */
const down='The Ink network didn’t respond. Preview links can’t load live data, so if you’re using one, try again on the live site. Otherwise, wait a minute and retry.';
const link=(t,u)=>{const a=el('a','more',t);a.href=u;a.target='_blank';a.rel='noopener noreferrer';return a};

/* ---------- token lookup ---------- */
const readToken=async a=>{
  const [n,s,d,sup,own,code,p1,p2,p3,b0,b1,blk]=await Q.read([...F.map(f=>Q.call(a,f)),['eth_getCode',[a,'latest']],...S.map(x=>['eth_getStorageAt',[a,x,'latest']]),Q.call(a,Q.balance(Q.ZERO)),Q.call(a,Q.balance(Q.DEAD)),['eth_blockNumber',[]]]);
  if(!code||code==='0x')return {none:'There’s no contract at this address on Ink. It may be a personal wallet or on another network.'};
  const supply=Q.num(sup),dec=Q.num(d);
  if(supply===null||dec===null||dec>36n)return {none:'There’s a contract here, but it doesn’t work like a standard token.'};
  const clone=/^0x363d3d373d3d3d363d73([0-9a-f]{40})/i.exec(code),imp=[p1,p3].map(Q.addr).find(x=>x&&x!==Q.ZERO),beacon=Q.addr(p2);
  const up=!!imp||!!(beacon&&beacon!==Q.ZERO),target=imp||(clone&&'0x'+clone[1]);
  let all=code,seen=!(beacon&&beacon!==Q.ZERO);if(target){const [c]=await Q.read([['eth_getCode',[target,'latest']]]);all+=c||''}
  return {a:Q.checksum(a),name:Q.text(n)||'Unnamed token',sym:Q.text(s)||'No symbol',dec:Number(dec),supply:supply.toString(),burn:((Q.num(b0)||0n)+(Q.num(b1)||0n)).toString(),owner:Q.addr(own),up,seen,mint:has(all,MINT),pause:has(all,PAUSE),block:parseInt(blk,16)}};
const showToken=(t,saved)=>{
  const sup=BigInt(t.supply),burn=BigInt(t.burn);
  const unknown=['Couldn’t tell','This contract’s code is stored somewhere this check doesn’t read.'];
  const rows=[
    ['Total supply',Q.units(sup,t.dec)+' '+t.sym,burn?Q.share(burn,sup)+' of it sits in the two usual burn addresses.':'None of it sits in the two usual burn addresses.'],
    ['Owner',!t.owner?'None listed':t.owner===Q.ZERO?'Given up':short(t.owner),!t.owner?'The contract doesn’t name an owner. Control can still exist in other forms.':t.owner===Q.ZERO?'No wallet holds the owner role now.':'This address holds the owner role. It may be a person, a team or another contract.',t.owner&&t.owner!==Q.ZERO?EXP+'address/'+t.owner:null],
    ['Can the code be changed?',t.up?'Yes':'No sign of it',t.up?'It’s upgradeable, so whoever controls upgrades can change how the token works.':'None of the common upgrade methods were found.'],
    ['Can more tokens be made?',...(t.mint?['Possibly','A minting function was found. Find out who is allowed to use it.']:t.seen?['No sign of it','No common minting function was found. Tokens can also be created in less usual ways.']:unknown)],
    ['Can transfers be paused?',...(t.pause?['Possibly','A pause function was found. Someone may be able to freeze transfers.']:t.seen?['No sign of it','No common pause function was found.']:unknown)]];
  const h=el('header'),nm=el('div');nm.append(el('b','',t.name),el('span','',t.sym));h.append(nm,el('span','',saved?'Saved example from December 26, 2026':'Read at block '+t.block.toLocaleString('en-US')));
  const dl=el('dl');dl.append(...rows.map(([k,v,w,u])=>{const d=el('div'),dd=el('dd');if(u){const a=link(v,u);a.className='';dd.append(a)}else dd.append(el('strong','',v));dd.append(el('p','',w));d.append(el('dt','',k),dd);return d}));
  const ad=el('p','full',t.a),r=el('div','row');r.append(link('View holders on Ink’s explorer',EXP+'token/'+t.a));
  $('res').replaceChildren(h,ad,dl,r);$('res').hidden=false};
let turn=0;
const look=async raw=>{
  const a=raw.trim(),me=++turn;$('ta').value=a;$('lm').textContent='';
  const bad=!Q.isAddr(a)?'Enter a full token address. It starts with 0x and has 42 characters.':Q.typo(a)?'This address has a typo. Its capital letters don’t match the rest of it, so copy it again from the source.':'';
  if(bad){$('res').hidden=true;$('lm').textContent=bad;return}
  $('lm').textContent='Reading from Ink…';$('res').classList.add('wait');
  try{const t=await readToken(a);if(me!==turn)return;
    if(t.none){$('res').hidden=true;$('lm').textContent=t.none}else{$('lm').textContent='';showToken(t)}}
  catch{if(me===turn){$('res').hidden=true;$('lm').textContent=down}}
  finally{if(me===turn)$('res').classList.remove('wait')}};
$('lf').addEventListener('submit',e=>{e.preventDefault();look($('ta').value)});
$('hf').addEventListener('submit',e=>{e.preventDefault();location.hash='lookup';look($('ha').value)});
const eg=[['kBTC','0x73E0C0d45E048D25Fc26Fa3159b0aA04BfA4Db98'],['USD₮0','0x0200C29006150606B650577BBE7B6248F58470c1'],['WETH','0x4200000000000000000000000000000000000006']];
$('eg').append(...eg.map(([n,a])=>{const b=el('button','',n);b.type='button';b.addEventListener('click',()=>look(a));return b}));
const SAVED=/*SAVED*/{"a":"0x73E0C0d45E048D25Fc26Fa3159b0aA04BfA4Db98","name":"Kraken Wrapped Bitcoin","sym":"kBTC","dec":8,"supply":"150176567719","burn":"1150","owner":"0xE8b1EB881A75543FbE6b250804CDC72aDBFAAB4d","up":true,"seen":true,"mint":true,"pause":true,"block":64760423}/*END*/;
if(SAVED){$('ta').value=SAVED.a;showToken(SAVED,true)}

/* ---------- live holding check ---------- */
let ht=0;
const hold=async()=>{
  const [a,w,m]=['pa','pw','pm'].map(i=>$(i).value.trim()),me=++ht,out=(s,p,c)=>{$('ps').textContent=s;$('pp').textContent=p;$('po').hidden=false;$('po').classList.toggle('off',c!==1)};
  const lim=Q.decimal(m);
  for(const [v,n] of [[a,'token'],[w,'wallet']]){
    if(!Q.isAddr(v))return out('Check the '+n+' address','It should start with 0x and have 42 characters.');
    if(Q.typo(v))return out('The '+n+' address has a typo','Its capital letters don’t match the rest of it. Copy it again from the source.')}
  if(lim===null||lim.split('.')[1].length>6||+lim>100)return out('Check the limit','Enter a percentage from 0 to 100, such as 2 or 0.5.');
  out('Reading from Ink…','');
  try{const [s,b,d,y,k]=await Q.read([Q.call(a,F[3]),Q.call(a,Q.balance(w)),Q.call(a,F[2]),Q.call(a,F[1]),['eth_blockNumber',[]]]);if(me!==ht)return;
    const sup=Q.num(s),bal=Q.num(b),dec=Q.num(d);
    if(sup===null||bal===null||dec===null||dec>36n)return out('No standard token found','Check that the token address is right and that it’s on Ink.');
    if(!sup)return out('This token has no supply','There’s nothing to compare yet.');
    const [i,f]=lim.split('.'),cap=BigInt(i+f.padEnd(6,'0')),ok=bal*100000000n<=sup*cap;
    out(ok?'Within the limit right now':'Over the limit right now',`${short(Q.checksum(w))} holds ${bal&&Q.units(bal,Number(dec))==='0'?'less than 0.01':Q.units(bal,Number(dec))} ${Q.text(y)||'tokens'}, which is ${Q.share(bal,sup).replace('Less','less')} of supply. The limit is ${m}%. Read at block ${parseInt(k,16).toLocaleString('en-US')}.`,ok?1:0)}
  catch{if(me===ht)out('Couldn’t check',down)}};
$('pf').addEventListener('submit',e=>{e.preventDefault();hold()});
$('px').addEventListener('click',()=>{$('pa').value=eg[2][1];$('pw').value=Q.DEAD;$('pm').value='1';hold()});

/* ---------- promise builder ---------- */
const kinds={
  cap:{t:'Limit what my wallet holds',f:['wallet','pct'],s:v=>`My wallet ${v.wallet} will hold no more than ${v.pct}% of ${v.token}.`},
  sell:{t:'Not sell before a date',f:['wallet','date'],s:v=>`My wallet ${v.wallet} won’t sell any ${v.token} before ${v.day}.`},
  lock:{t:'Keep liquidity locked',f:['wallet','date'],s:v=>`${v.token} liquidity will stay locked in ${v.wallet} until ${v.day}.`},
  burn:{t:'Burn part of the fees',f:['wallet','pct','date'],s:v=>`Starting ${v.day}, ${v.pct}% of ${v.token} fees collected by ${v.wallet} will be burned every week.`},
  mint:{t:'Stop making new tokens',f:['date'],s:v=>`No new ${v.token} will be created after ${v.day}.`}};
const B={token:'b-token',wallet:'b-wallet',pct:'b-pct',date:'b-date'};
$('b-kind').append(...Object.entries(kinds).map(([k,v])=>{const o=el('option','',v.t);o.value=k;return o}));
let ready='';
const build=()=>{
  const k=kinds[$('b-kind').value],v={},miss=[];
  for(const n in B)v[n]=$(B[n]).value.trim();
  for(const n of ['wallet','pct','date'])$('g-'+n).hidden=!k.f.includes(n);
  $('l-wallet').textContent=$('b-kind').value==='lock'?'Lock contract address':'Wallet address';
  if(!v.token)miss.push('a token name');
  if(k.f.includes('wallet')&&(!Q.isAddr(v.wallet)||Q.typo(v.wallet)))miss.push('a correct address');
  const p=Q.decimal(v.pct);if(k.f.includes('pct')&&(p===null||+p>100||(+p===0&&$('b-kind').value==='burn')))miss.push('a percentage');
  if(k.f.includes('date')){const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(v.date),d=m&&new Date(+m[1],m[2]-1,+m[3]),n=new Date();n.setHours(0,0,0,0);
    if(!d||d<n)miss.push('a date from today onward');else v.day=d.toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric'})}
  const blank={token:v.token||'your token',wallet:v.wallet||'0x…',pct:v.pct||'…',day:v.day||'…'};
  ready=miss.length?'':k.s(v);$('bt').textContent=k.s(blank);
  $('bs').textContent=miss.length?'Still needs '+miss.join(', ').replace(/, ([^,]*)$/,' and $1')+'.':'Ready to share. Anyone can test this promise.';
  $('bc').disabled=!!miss.length;$('bc').textContent='Copy promise'};
['b-kind',...Object.values(B)].forEach(i=>$(i).addEventListener('input',build));
$('bf').addEventListener('submit',e=>e.preventDefault());
$('bc').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(ready);$('bc').textContent='Copied'}catch{$('bs').textContent='Copying is blocked here. Select the promise text and copy it yourself.'}});
build();
window.Inqavo.readToken=readToken;

/* keep typed values when a new version of the preview loads */
const keep=['ta','ha','pa','pw','pm','b-kind',...Object.values(B)];
window.Inqavo.keep={get:()=>keep.map(i=>$(i).value),set:v=>{if(Array.isArray(v)&&v.length===keep.length){keep.forEach((i,j)=>$(i).value=v[j]);build()}}};
}
