import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditPower} from '../src/core/gp104-power-audit.js';
import {readVfeModel,evaluateFixedQuadratic,evaluateVfe} from '../src/core/gp104-equation-engine.js';
import {semanticR4} from '../src/core/gp104-semantic-r4.js';
const c=[20159099,-4599,0],clamp=[10100000,12600000];
test('BigInt fixed point: signed coefficients, exact fractional input, and both clamps',()=>{
 const a=evaluateFixedQuadratic(c,3317,2,10,clamp);assert.equal(a.value,1253165.75);assert.equal(evaluateFixedQuadratic(c,16661,8,10,clamp).value,1058110.6625);
 assert.equal(evaluateFixedQuadratic(c,0,1,10,clamp).value,1260000);assert.equal(evaluateFixedQuadratic(c,3000,1,10,clamp).value,1010000);
 assert.throws(()=>evaluateFixedQuadratic(c,0,1,0,clamp));assert.throws(()=>evaluateFixedQuadratic(c,0,0,10,clamp));assert.throws(()=>evaluateFixedQuadratic(c,1,1,10,[2,1]));
});
const v=(o={})=>({type:3,min:0,max:105,children:[],...o});const e=(o={})=>({type:1,variable:0,next:255,unit:2,flags:0,min:0,max:1000,coefficients:[100,2,0],children:[],...o});
test('Float graph: quadratic, compare, min/max, variable product, and limits',()=>{
 const model={variables:[v(),v({type:5,children:[0,0],max:10000})],equations:[e(),e({coefficients:[500,0,0]}),e({type:2,children:[0,1],maximum:true}),e({type:3,children:[1,0],criterion:60,comparison:1}),e({variable:1,coefficients:[0,1,0]})]};
 assert.equal(evaluateVfe(model,0,{0:50}).value,200);assert.equal(evaluateVfe(model,2,{0:50}).value,500);assert.equal(evaluateVfe(model,3,{0:60}).value,500);assert.equal(evaluateVfe(model,3,{0:59}).value,218);assert.equal(evaluateVfe(model,4,{0:20}).value,400);
});
test('Missing hardware inputs, unsupported fixed point, cycles and bad units fail closed',()=>{
 const a={variables:[v()],equations:[e()]};assert.throws(()=>evaluateVfe(a,0,{}),/missing variable/);a.equations[0].type=4;assert.throws(()=>evaluateVfe(a,0,{0:50}),/unsupported/);a.equations[0]=e({next:0});assert.throws(()=>evaluateVfe(a,0,{0:50}),/not verified/);assert.throws(()=>evaluateVfe(a,0,{0:50},{nextMode:'candidate-add'}),/cyclic/);a.equations=[e({type:2,children:[1,2]}),e(),e({unit:1})];assert.throws(()=>evaluateVfe(a,0,{0:50}),/unit mismatch/);a.variables[0]=v({type:6,children:[0,0]});a.equations=[e()];assert.throws(()=>evaluateVfe(a,0,{0:50}),/cyclic/);
});
for(const path of (process.env.GP104_ROM_PATHS||'').split('|').filter(Boolean))test('Actual GP104 math and private table fields: '+path.split('/').at(-1),()=>{
 const b=readFileSync(path),a=auditPower(b),t=a.tables.find(t=>t.slot===0x20),m=readVfeModel(b,t),r=semanticR4(b,a),f=k=>r.fields.find(x=>x.key.endsWith(k))?.value;
 assert.equal(m.equations[2].type,4);assert.deepEqual(m.equations[2].fixedCoefficients,c);assert.deepEqual(m.equations[2].fixedBounds,clamp);assert.equal(evaluateVfe(m,0,{1:60}).value,1058906.25);assert.equal(evaluateVfe(m,3,{}).value,1200000);assert.equal(f('Equation 2 · 比例 S=10 模拟（低/中/高输入）'),'1253.16575 / 1155.638206 / 1058.110662 mV');assert.equal(f('漏电功耗表 · Header · 重复占位模式记录数量'),'8');assert.equal(f('温度校正表 · Entry 0 · 候选 Q8.8 仿射模型'),'T′ = 1 × T + 0');assert.equal(f('显存系统低功耗表 · Header · 空闲阈值'),'100 µs');assert.equal(f('显存系统低功耗表 · Entry 2 · RPPG 有效配置'),'主功能未启用');assert.equal(r.links.filter(x=>x.state==='有效').length,path.includes('华素片')?4:3);
 assert(r.fields.every(x=>x.offset>=0&&x.offset+x.size<=b.length));assert.throws(()=>readVfeModel(b.subarray(0,t.offset+100),t));
});
