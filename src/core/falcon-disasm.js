import {RULES} from './falcon-opcodes.js';
// Static mnemonic/operand preview for FUC5. ISA revision is independent of descriptor revision.
// Unsupported atoms are visibly left incomplete; never resynchronize through unknown bytes.
const FEATURES=2|4|16,compiled=RULES.filter(r=>(r[4]&FEATURES)===r[4]).map(([family,val,mask,len,features,name,atoms])=>({family,val:BigInt(val),mask:BigInt(mask),len,name,atoms}));
const dispatch=Array.from({length:256},(_,x)=>compiled.filter(r=>r.family===(x<192?0:1)&&(BigInt(x)&(r.mask&255n))===(r.val&255n)));
const hx=v=>'0x'+v.toString(16).toUpperCase();
function unsigned(b,p,n){let v=0;for(let j=0;j<n;j++)v+=b[p+j]*2**(j*8);return v;}
const signed=(v,n)=>v>=2**(n-1)?v-2**n:v;
function operands(rule,b,p,len){
 const atoms=[],first=b[p],second=b[p+1]??0,third=b[p+2]??0;
 let mnemonic=rule.name;
 for(const a of rule.atoms){
  if(a==='T(sz)'){mnemonic+=['.b','.h','.w'][first>>>6]??'';continue;}
  if(a==='REG0'){atoms.push('$r'+(first&15));continue;}
  if(a==='REG1'){atoms.push('$r'+(second>>>4));continue;}
  if(a==='REG2'){atoms.push('$r'+(second&15));continue;}
  if(a==='REG3'){atoms.push('$r'+(third>>>4));continue;}
  const m=/^(F?IMM)(8|16|24|32)(S?)$/.exec(a);
  if(m){const pos=m[1]==='FIMM'?1:2,n=Number(m[2])/8;if(pos+n>len){atoms.push('?');continue;}const v=unsigned(b,p+pos,n);atoms.push(m[3]?String(signed(v,n*8)):hx(v));continue;}
  if(a==='T(i)'||a==='T(is)'){const n=(first&1)?2:1;if(2+n<=len){const v=unsigned(b,p+2,n);atoms.push(a==='T(is)'?String(signed(v,n*8)):hx(v));}else atoms.push('?');continue;}
  if(a==='SP'){atoms.push('$sp');continue;}
  if(a==='T(ct)'||a==='T(abt)'){const n=(first&1)?2:1;if(2+n<=len)atoms.push(hx(unsigned(b,p+2,n)));else atoms.push('?');continue;}
  if(a==='LLCTARG'||a==='FCTARG'){atoms.push(hx(unsigned(b,p+1,a==='LLCTARG'?3:2)));continue;}
  atoms.push('<?>');
 }
 return {mnemonic,operands:atoms.join(', '),partial:atoms.includes('<?>')||atoms.includes('?')};
}
export function decodeFalconPreview(b,start,length,maxInstructions=128){
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(length)||start<0||length<0||start+length>b.length||!Number.isSafeInteger(maxInstructions)||maxInstructions<1)return {instructions:[],status:'invalid',consumed:0};
 const end=start+length,instructions=[];let p=start,status='complete';
 while(p<end&&instructions.length<Math.min(maxInstructions,512)){
  let word=0n;for(let j=0;j<Math.min(6,end-p);j++)word|=BigInt(b[p+j])<<BigInt(j*8);
  const rule=dispatch[b[p]].find(r=>(word&r.mask)===r.val);
  if(!rule||!rule.name){status='unknown-opcode';break;}
  const len=rule.len||((b[p]&1)?4:3);
  if(p+len>end||rule.mask>>BigInt(len*8)){status='truncated';break;}
  instructions.push({offset:p,size:len,...operands(rule,b,p,len)});p+=len;
 }
 if(p<end&&status==='complete')status='budget';
 return {instructions,status,consumed:p-start};
}
