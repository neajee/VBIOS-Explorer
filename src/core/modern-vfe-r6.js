// Modern VFE geometry and typed record reading. Based on VIX structure.py,
// tables.py and blackwell.py; fixed-point scales and kind 7 remain unknown.
export function readModernVfe(b,p,limit){
 const fits=(q,n)=>Number.isSafeInteger(q)&&q>=0&&Number.isSafeInteger(n)&&n>=0&&q+n<=Math.min(limit,b.length);
 if(!fits(p,11)||b[p]!==48)return null;
 const h=b[p+1],vr=b[p+2],vc=b[p+3],er=b[p+4],ec=b[p+5]+256*b[p+10];
 const ada=h===11&&vr===25&&vc===50&&er===25,blackwell=h===14&&vr===29&&vc===255&&er===25;
 if(!ada&&!blackwell||!ec||ec>2048||!fits(p,h+vc*vr+ec*er))return null;
 const view=new DataView(b.buffer,b.byteOffset,b.byteLength),f=q=>view.getFloat32(q,true),i=q=>view.getInt32(q,true);
 const ep=p+h+vc*vr,none=65535;
 const variables=Array.from({length:vc},(_,id)=>{const q=p+h+id*vr;return {id,offset:q,type:b[q],min:f(q+1),max:f(q+5),children:[b[q+9],b[q+10]]};});
 const equations=Array.from({length:ec},(_,id)=>{const q=ep+id*er,type=b[q],flags=b[q+23]>>>4,wide=k=>b[q+k]+256*b[q+k+4];return {id,offset:q,type,variable:b[q+1],next:b[q+2]+256*b[q+24],unit:b[q+23]&15,flags,min:f(q+3),max:f(q+7),fixedBounds:[i(q+3),i(q+7)],coefficients:[f(q+11),f(q+15),f(q+19)],fixedCoefficients:[i(q+11),i(q+15),i(q+19)],children:type===2?[wide(11),wide(12)]:type===3?[wide(15),wide(16)]:[],maximum:!!(b[q+13]&1),criterion:f(q+11),criterionEquation:type===3&&flags&1?view.getUint16(q+11,true):null,comparison:b[q+17]&7};});
 const links=[];for(const e of equations){if(!e.type)continue;for(const [kind,index] of [['next',e.next],...e.children.map(v=>['child',v]),...(e.criterionEquation===null?[]:[['criterion',e.criterionEquation]])])if(index!==none)links.push({from:e.id,kind,index,valid:index<ec,active:index<ec&&!!equations[index].type});}
 return {family:ada?'Ada layout':'Blackwell layout',p,h,vr,vc,er,ec,ep,none,variables,equations,links};
}
// Offline model only: opt in to inferred additive next-links. Never infer fuse input.
export function evaluateModernVfe(model,id,inputs,{nextMode='reject'}={}){
 if(!['reject','candidate-add'].includes(nextMode))throw Error('invalid next mode');
 const {equations,variables,none}=model,cache=new Map(),active=new Set();let steps=0;
 const bounded=(x,lo,hi)=>{if(![x,lo,hi].every(Number.isFinite)||lo>hi)throw Error('non-finite or inverted bounds');return Math.min(hi,Math.max(lo,x));};
 function memo(k,fn){if(cache.has(k))return cache.get(k);if(++steps>4096||active.has(k)||active.size>=256)throw Error('cycle/depth/budget limit '+k);active.add(k);try{const v=fn();if(!Number.isFinite(v))throw Error('non-finite result');cache.set(k,v);return v;}finally{active.delete(k);}}
 function variable(id){return memo('v'+id,()=>{const r=variables[id];if(!r||!r.type)throw Error('invalid variable '+id); // modern variable internals are not assumed
  if(!Object.hasOwn(inputs,id)||!Number.isFinite(inputs[id]))throw Error('missing explicit variable '+id);return bounded(inputs[id],r.min,r.max);});}
 function equation(id){return memo('e'+id,()=>{const e=equations[id];if(!e||![1,2,3].includes(e.type)||e.flags&~1||e.flags&&e.type!==3)throw Error('unsupported equation '+id);let y;
  const child=n=>{if(equations[n]?.unit!==e.unit)throw Error('output unit mismatch '+id);return equation(n);};
  if(e.type===1){const [a,b,c]=e.coefficients,x=b===0&&c===0?0:variable(e.variable);y=(c*x+b)*x+a;}
  else if(e.type===2){const [a,b]=e.children.map(child);y=e.maximum?Math.max(a,b):Math.min(a,b);}
  else{const x=variable(e.variable);if(e.criterionEquation!==null)throw Error('criterion equation units unverified '+id);const c=e.criterion;if(!Number.isFinite(c)||e.comparison>2)throw Error('invalid compare '+id);y=child(e.children[(e.comparison===0?x===c:e.comparison===1?x>=c:x>c)?0:1]);}
  y=bounded(y,e.min,e.max);if(e.next!==none){if(nextMode!=='candidate-add')throw Error('next-link arithmetic unverified '+id);y+=child(e.next);}return y;
 });}
 return {value:equation(id),unit:equations[id].unit,confidence:nextMode==='candidate-add'?'candidate-additive-chain':'offline-model',visited:cache.size};
}
