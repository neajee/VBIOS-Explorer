/** Read-only GP104 VFE calculation engine. No eval, no code generation or hardware access.
 * Float expressions are offline mathematical models, not PMU emulation.
 * Fixed point calculation uses exact rational arithmetic with caller-declared scales.
 */
export function evaluateFixedQuadratic(coefficients, xNumerator, xDenominator, scale, clamp=null){
 const c=coefficients.map(BigInt),x=BigInt(xNumerator),d=BigInt(xDenominator),s=BigInt(scale);
 if(c.length!==3||d<=0n||s<=0n||s>1000000000000n||d>1000000000000n||x>1000000000000000n||x< -1000000000000000n||c.some(v=>v< -2147483648n||v>2147483647n))throw Error('invalid fixed-point input');
 let num=c[0]*d*d+c[1]*x*d+c[2]*x*x; const den=d*d*s;
 if(clamp){const lo=BigInt(clamp[0])*d*d,hi=BigInt(clamp[1])*d*d;if(lo>hi)throw Error('inverted bounds');if(num<lo)num=lo;if(num>hi)num=hi;}
 return {numerator:num.toString(),denominator:den.toString(),value:Number(num)/Number(den)};
}
export function readVfeModel(b,t){
 const a=t?.arrays?.[0],e=t?.arrays?.[1];
 if(t?.status!=='结构已校验'||t.version!==0x30||a?.stride!==25||e?.stride!==24||a.count>255||e.count>255||a.offset<t.offset||e.offset!==a.offset+a.count*25||e.offset+e.count*24>t.end||t.end>b.length)throw Error('unreviewed VFE geometry');
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),f=p=>v.getFloat32(p,true),i=p=>v.getInt32(p,true),u=p=>v.getUint32(p,true);
 const variables=Array.from({length:a.count},(_,n)=>{let p=a.offset+n*25;return {id:n,offset:p,type:b[p],min:f(p+1),max:f(p+5),children:[b[p+9],b[p+10]]};});
 const equations=Array.from({length:e.count},(_,n)=>{let p=e.offset+n*24;return {id:n,offset:p,type:b[p],variable:b[p+1],next:b[p+2],unit:b[p+23]&15,flags:b[p+23]>>>4,min:f(p+3),max:f(p+7),fixedBounds:[i(p+3),i(p+7)],coefficients:[f(p+11),f(p+15),f(p+19)],fixedCoefficients:[i(p+11),i(p+15),i(p+19)],children:b[p]===2?[b[p+11],b[p+12]]:b[p]===3?[b[p+15],b[p+16]]:b[p]===6?[b[p+11]]:[],maximum:!!(u(p+11)&65536),criterion:f(p+11),comparison:b[p+17]&7};});
 return {variables,equations};
}
export function evaluateVfe(model,id,inputs,{nextMode='reject'}={}){
 // Input values must be explicitly supplied in raw VFE units. Never substitute fuse defaults.
 if(!['reject','candidate-add'].includes(nextMode))throw Error('invalid next mode');
 const {variables,equations}=model,vm=new Map(),em=new Map(),visiting=new Set();let steps=0;
 const check=(key)=>{if(++steps>2048)throw Error('evaluation budget exceeded');if(visiting.has(key))throw Error('cyclic dependency '+key);visiting.add(key);};
 const clamp=(x,lo,hi)=>{if(![x,lo,hi].every(Number.isFinite)||lo>hi)throw Error('invalid numeric bounds');return Math.max(lo,Math.min(hi,x));};
 function variable(n){if(vm.has(n))return vm.get(n);const r=variables[n],k='v'+n;check(k);try{if(!r||!r.type)throw Error('invalid variable '+n);let x;if([5,6].includes(r.type)){const [a,b]=r.children.map(variable);x=r.type===5?a*b:a+b;}else{if(!Object.hasOwn(inputs,n)||!Number.isFinite(inputs[n]))throw Error('missing variable '+n);x=inputs[n];}x=clamp(x,r.min,r.max);vm.set(n,x);return x;}finally{visiting.delete(k);}}
 function equation(n){if(em.has(n))return em.get(n);const r=equations[n],k='e'+n;check(k);try{if(!r||r.flags||![1,2,3].includes(r.type))throw Error('unsupported equation '+n);let y;
  if(r.type===1){const [a,b,c]=r.coefficients;const x=b===0&&c===0?0:variable(r.variable);y=(c*x+b)*x+a;}
  else if(r.type===2){const [a,b]=r.children;for(const z of [a,b])if(equations[z]?.unit!==r.unit)throw Error('output unit mismatch '+n);y=r.maximum?Math.max(equation(a),equation(b)):Math.min(equation(a),equation(b));}
  else {const x=variable(r.variable),c=r.criterion; if(!Number.isFinite(c)||r.comparison>2)throw Error('unsupported comparison '+n);const z=r.children[(r.comparison===0?x===c:r.comparison===1?x>=c:x>c)?0:1];if(equations[z]?.unit!==r.unit)throw Error('output unit mismatch '+n);y=equation(z);}
  y=clamp(y,r.min,r.max);if(r.next!==255){if(nextMode!=='candidate-add')throw Error('next-link arithmetic not verified '+n);if(equations[r.next]?.unit!==r.unit)throw Error('next-link unit mismatch '+n);y+=equation(r.next);}if(!Number.isFinite(y))throw Error('non-finite result');em.set(n,y);return y;
 }finally{visiting.delete(k);}}
 return {value:equation(id),unit:equations[id].unit,confidence:nextMode==='candidate-add'?'candidate-additive-chain':'offline-model',visitedEquations:em.size,visitedVariables:vm.size};
}
