import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {parseROM} from '../src/core/parser.js';import {semanticR3} from '../src/core/gp104-semantic-r3.js';import {auditPower} from '../src/core/gp104-power-audit.js';
function parse(b,name){return parseROM(b,name);}
const paths=(process.env.GP104_ROM_PATHS||'').split('|').filter(Boolean);
for(const path of paths)test('Source parser: '+path.split('/').at(-1),()=>{
 const b=readFileSync(path),r=parse(b,path),a=auditPower(b);assert.equal(r.powerAudit.status,'integrated');assert.equal(r.powerAudit.nonempty,32);assert.equal(r.powerAudit.representedTables,32);assert.equal(r.warnings.length,0);assert.equal(r.powerAudit.links.filter(x=>x.state==='越界').length,0);
 const f=(k)=>r.fields.find(f=>f.key===k)?.value;
 const vp='P v2 · 虚拟 P-State 表 · ',fan='P v2 · 风扇散热器表 · ';
 assert.match(f(vp+'Entry 0 · 阶梯频率 (Q15)'),/^1607\.098083 MHz.*候选/);assert.match(f(vp+'Entry 2 · 阶梯频率 (Q15)'),/^1733\.605804 MHz.*候选/);assert.equal(f(vp+'Entry 0 · Clock 0 · Frequency'),undefined);assert.match(f(fan+'Entry 0 · 最低转速'),/^1100 RPM.*候选/);assert.match(f(fan+'Entry 0 · 最高转速'),/^4000 RPM.*候选/);assert.equal(f('P v2 · 电流变化率 DI/DT 表 · Header · 全零记录数量'),'32');assert.equal(f('P v2 · 电流变化率 DI/DT 表 · Header · 非全零记录数量'),'0');
 for(const x of r.fields){if(x.offset!=null){assert(x.offset>=0&&x.offset+x.size<=b.length,x.key);}if(x.target!=null)assert(x.target>=0&&x.target<b.length,x.key);}
 const eq='P v2 · 连续虚拟分档表 · Equation 2 · ';assert.equal(f(eq+'定点系数 C1'),'-4599');assert.match(f(eq+'比例 S=10 模拟（低/中/高输入）'),/1253\.16575.*候选/);assert.equal(f('P v2 · 显存系统低功耗表 · Header · Idle threshold'),undefined);assert.equal(f('P v2 · 显存系统低功耗表 · Header · 空闲阈值'),'100 µs');assert.equal(f('P v2 · 温度校正表 · Entry 0 · 候选 Q8.8 仿射模型'),'T′ = 1 × T + 0 （候选）');
 // Deliberately change the VP discriminator: no candidate replacement should occur.
 const vpTable=a.tables.find(x=>x.slot===0x38);const corrupt=Buffer.from(b);corrupt[vpTable.arrays[0].offset]=0;assert.equal(semanticR3(corrupt,a).replace.length,0);
 const truncated=semanticR3;assert.throws(()=>truncated(b.subarray(0,vpTable.offset+20),a));
 console.log(JSON.stringify({name:path.split('/').at(-1),fields:r.fields.length,tables:r.powerAudit.representedTables,links:r.powerAudit.links.length,frequency:f(vp+'Entry 0 · 阶梯频率 (Q15)'),maxFan:f(fan+'Entry 0 · 最高转速')}));
});
test('No synthetic layout is accepted on version mismatch',()=>{const a={tables:[{slot:0x38,status:'结构已校验',version:0x10,header:16,offset:0,end:16,arrays:[]}]};assert.deepEqual(semanticR3(new Uint8Array(16),a),{fields:[],replace:[]});});
