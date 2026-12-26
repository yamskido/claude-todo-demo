/* Shared helpers: keccak-256, address checksums, and read-only calls to the public Ink network. */
window.Inqavo=(()=>{
const RC=[],ROT=[];{ /* build the keccak round constants */
  let r=1;for(let i=0;i<24;i++){let c=0n;for(let j=0;j<7;j++){if(r&1)c|=1n<<BigInt((1<<j)-1);r=r&128?(r<<1)^0x171:r<<1}RC.push(c)}
  let x=1,y=0;for(let t=0;t<24;t++){ROT.push([x,y,BigInt(((t+1)*(t+2)/2)%64)]);[x,y]=[y,(2*x+3*y)%5]}}
const M=(1n<<64n)-1n,rol=(v,n)=>n?((v<<n)|(v>>(64n-n)))&M:v;
const keccak=text=>{
  const d=[...new TextEncoder().encode(text)],s=Array(25).fill(0n);d.push(1);while(d.length%136)d.push(0);d[d.length-1]|=128;
  for(let o=0;o<d.length;o+=136){
    for(let i=0;i<136;i++)s[i>>3]^=BigInt(d[o+i])<<BigInt(8*(i%8));
    for(const rc of RC){
      const c=[0,1,2,3,4].map(x=>s[x]^s[x+5]^s[x+10]^s[x+15]^s[x+20]);
      for(let i=0;i<25;i++)s[i]^=c[(i+4)%5]^rol(c[(i+1)%5],1n);
      const b=[...s];for(const [x,y,n] of ROT)b[y+5*((2*x+3*y)%5)]=rol(s[x+5*y],n);
      for(let y=0;y<25;y+=5)for(let x=0;x<5;x++)s[x+y]=b[x+y]^(~b[(x+1)%5+y]&M&b[(x+2)%5+y]);
      s[0]^=rc}}
  return s.slice(0,4).map(v=>v.toString(16).padStart(16,'0').match(/../g).reverse().join('')).join('')};
const isAddr=a=>/^0x[0-9a-f]{40}$/i.test(a);
const checksum=a=>{const h=a.slice(2).toLowerCase(),k=keccak(h);return '0x'+[...h].map((c,i)=>parseInt(k[i],16)>7?c.toUpperCase():c).join('')};
/* capital letters in an address are a built-in typo check; all-lowercase or all-uppercase addresses carry none */
const typo=a=>{const h=a.slice(2);return h!==h.toLowerCase()&&h!==h.toUpperCase()&&checksum(a)!=='0x'+h};
/* decimals are compared as text and whole numbers, so nothing is rounded */
const decimal=s=>{const m=/^(\d*)(?:\.(\d*))?$/.exec(s);return m&&(m[1]||m[2])?(m[1].replace(/^0+/,'')||'0')+'.'+(m[2]||'').replace(/0+$/,''):null};
const units=(v,d,max=2)=>{const s=v.toString().padStart(d+1,'0'),w=s.slice(0,s.length-d),f=d?s.slice(-d).slice(0,max).replace(/0+$/,''):'';return w.replace(/\B(?=(\d{3})+$)/g,',')+(f?'.'+f:'')};
const share=(part,all)=>{if(!part)return '0%';const p=part*1000000n/all;return p?units(p,4,part*100n<all?4:2)+'%':'Less than 0.0001%'};
const RPC='https://rpc-gel.inkonchain.com';
const read=async calls=>{
  const r=await fetch(RPC,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(calls.map(([method,params],id)=>({jsonrpc:'2.0',id,method,params}))),signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('network');const j=await r.json();if(!Array.isArray(j)||j.length!==calls.length)throw Error('network');
  return j.sort((a,b)=>a.id-b.id).map(x=>{
    if(x.error&&x.error.code!==3&&!/revert|invalid opcode|out of gas|invalid jump|stack underflow/i.test(x.error.message))throw Error('network');
    return x.result??null})};
const call=(to,data)=>['eth_call',[{to,data},'latest']];
const num=h=>h&&h.length>=66?BigInt(h.slice(0,66)):null;
const addr=h=>h&&h.length>=66?checksum('0x'+h.slice(26,66)):null;
/* names come from strangers' contracts: decode, drop hidden characters, and keep them short */
const text=h=>{if(!h||h.length<66)return '';try{
  const b=Uint8Array.from(h.slice(2).match(/../g),x=>parseInt(x,16)),dec=new TextDecoder();
  const n=b.length>=64&&num(h)===32n?Number(BigInt('0x'+h.slice(66,130))):-1;
  return dec.decode(n>=0?b.slice(64,64+Math.min(n,200)):b.slice(0,32)).replace(/[\p{C}\u2028\u2029]/gu,'').trim().slice(0,60)}catch{return ''}};
const balance=a=>'0x70a08231'+a.slice(2).toLowerCase().padStart(64,'0');
return {keccak,isAddr,checksum,typo,decimal,units,share,read,call,num,addr,text,balance,ZERO:'0x'+'0'.repeat(40),DEAD:'0x000000000000000000000000000000000000dEaD'};
})();
