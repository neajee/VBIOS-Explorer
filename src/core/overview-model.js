// Automatically derive bounded, read-only overview charts from parsed firmware.
// Never invent fuse readings, telemetry or fixed-point scales.
import {buildPowerWorkbench,equationDependencies,sweepEquation,variableUnit} from './power-workbench.js';
const finite=Number.isFinite;
export function automaticCurves(model,max=6){
 if(!model)return [];
 const curves=[],seen=new Set();
 // Prefer voltage-output temperature models, then other single-input curves.
 const equations=model.equations.filter(e=>e.type===1&&!e.flags&&e.next===(model.none??255)&&[1,2,4,9].includes(e.unit)&&e.coefficients?.every(finite)&&(e.coefficients[1]||e.coefficients[2])).sort((a,b)=>(Number([2,4].includes(b.unit)&&model.variables[b.variable]?.type===3)-Number([2,4].includes(a.unit)&&model.variables[a.variable]?.type===3))||a.id-b.id);
 for(const e of equations.slice(0,128)){
  if(curves.length>=max)break;
  const d=equationDependencies(model,e.id),v=model.variables[e.variable];
  if(d.problems.length||d.inputs.length!==1||d.inputs[0]!==e.variable||!v||!finite(v.min)||!finite(v.max)||v.min>=v.max||Math.max(Math.abs(v.min),Math.abs(v.max))>1e9)continue;
  const k=JSON.stringify([e.variable,e.unit,e.coefficients,e.min,e.max]);if(seen.has(k))continue;
  try{const r=sweepEquation(model,e.id,{},e.variable,v.min,v.max,undefined,41);if(r.points.some(p=>!finite(p.y)))continue;seen.add(k);curves.push({...r,id:e.id,variable:e.variable,xUnit:variableUnit(v,!!model.none)});}catch{/* unsupported equation: leave it unplotted */}
 }
 return curves;
}
export function imageSegments(images,size){
 if(!Number.isSafeInteger(size)||size<=0)return [];
 const result=[];let cursor=0;
 for(const im of (images??[]).filter(x=>Number.isSafeInteger(x.base)&&Number.isSafeInteger(x.length)&&x.base>=0&&x.length>0&&x.base+x.length<=size).sort((a,b)=>a.base-b.base).slice(0,64)){
  if(im.base<cursor)continue;
  if(im.base>cursor)result.push({base:cursor,length:im.base-cursor,type:null});
  result.push({base:im.base,length:im.length,type:im.type});cursor=im.base+im.length;
 }
 if(cursor<size)result.push({base:cursor,length:size-cursor,type:null});
 return result;
}
export function overviewModel(report,bytes){
 const m=buildPowerWorkbench(report,bytes),groups=new Map();
 for(const f of report.fields??[]){const k=f.group||'Other';groups.set(k,(groups.get(k)||0)+1);}
 const distribution=[...groups].map(([name,value])=>({name,value})).sort((a,b)=>b.value-a.value);
 const totals={documented:0,candidate:0,unknown:0,simulation:0,other:0};
 for(const row of m.coverage)for(const k of Object.keys(totals))totals[k]+=row[k];
 const eq=m.vfe?.equations??[],types={};for(const e of eq)types[e.type]=(types[e.type]||0)+1;
 const graphs=[];for(const e of eq){if(![2,3].includes(e.type))continue;const d=equationDependencies(m.vfe,e.id,24);if(d.edges.length&&d.edges.length<=32&&!d.problems.length){graphs.push({id:e.id,edges:d.edges});break;}}
 return {...m,distribution,totals,types,graphs,curves:automaticCurves(m.vfe),segments:imageSegments(report.images,bytes.length)};
}
