// Stable occurrence keys prevent duplicate fields from being silently overwritten.
export function compareFields(a,b){
 const index=report=>{const map=new Map(),counts=new Map();for(const f of report.fields){if(f.key==='文件名')continue;const k=f.group+' / '+f.key,n=(counts.get(k)||0)+1;counts.set(k,n);map.set(k+' #'+n,f);}return map;};
 const x=index(a),y=index(b);return [...new Set([...x.keys(),...y.keys()])].flatMap(key=>{const a=x.get(key),b=y.get(key);return a?.value!==b?.value?[{key,a,b}]:[];});
}
export function countDifferent(a,b){let count=0;const n=Math.max(a.length,b.length);for(let i=0;i<n;i++)if(a[i]!==b[i])count++;return count;}
