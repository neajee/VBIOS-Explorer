import test from 'node:test';import assert from 'node:assert/strict';import {integrateCorpusFields} from '../src/core/corpus-fields-r5.js';
function fixture(){const b=new Uint8Array(4096),v=new DataView(b.buffer),fields=[];const ptr=(key,p)=>fields.push({key,target:p,group:'显存配置',offset:0,size:2});ptr('M v2 · 显存 Strap 映射表',100);ptr('M v2 · 显存信息表',120);ptr('P v2 · 显存频率表',200);ptr('P v2 · 显存时序微调表',400);fields.push({key:'M v2 · 显存 Strap 配置数',offset:50,size:1,value:'2'});b[50]=2;b.set([0,1],100);b.set([16,4,4,2],120);b.set([17,26,20,11,2,2],200);v.setUint16(228,100,true);b[246]=0;b[257]=255;v.setUint16(268,101,true);v.setUint16(270,200,true);b[288]=1;b[299]=3;b.set([32,6,4,0,0,2],400);b[406]=1;b[410]=2;return {b,report:{images:[{base:0,length:4096,type:0,vendor:0x10de}],fields,warnings:[]}};}
test('Declared strap count, FF, out-of-range and zero records are distinct',()=>{const {b,report}=fixture();let r=integrateCorpusFields(report,b);assert.equal(r.corpusAudit.memory.groups[0].state,'完整覆盖');assert.equal(r.corpusAudit.memory.groups[1].state,'存在无效引用');assert.equal(r.corpusAudit.memory.groups[1].missing,1);assert.equal(r.corpusAudit.memory.groups[1].invalid,1);b[410]=0;r=integrateCorpusFields(report,b);assert.equal(r.corpusAudit.memory.groups[0].invalid,1);});
test('Reject truncated records without partial speculative coverage',()=>{const {b,report}=fixture();b[405]=255;assert.equal(integrateCorpusFields(report,b.subarray(0,420)).corpusAudit.memory,undefined);});
test('Ada high-byte count and next reference are bounded',()=>{const b=new Uint8Array(12000),p=100; b.set([48,11,25,50,25,0,0,0,0,0,1],p);const e=p+11+50*25;b[e]=1;b[e+2]=255;b[e+24]=255;const r={images:[{base:0,length:b.length,type:0,vendor:0x10de}],fields:[{key:'P v2 · 连续虚拟分档表',target:p,offset:20,size:4},{key:'P v2 · 连续虚拟分档表 · Equation count',value:'0',offset:p+5,size:1}],warnings:[]};let x=integrateCorpusFields(r,b);assert.equal(x.corpusAudit.vfe.equationSlots,256);assert.equal(x.corpusAudit.vfe.active,1);assert(!x.fields.some(f=>f.key.endsWith('Equation count')));b[p+10]=255;x=integrateCorpusFields(r,b);assert.equal(x.corpusAudit.vfe,undefined);});

test('Memory association rejects deprecated short 0x11 header',()=>{const {b,report}=fixture();b[201]=6;assert.equal(integrateCorpusFields(report,b).corpusAudit.memory,undefined);});

test('Reversed memory frequency range never contributes valid timing coverage',()=>{
 const {b,report}=fixture();const v=new DataView(b.buffer);
 // Both ranges originally have timing references; corrupt their frequency bounds.
 v.setUint16(226,200,true);v.setUint16(228,100,true);
 v.setUint16(268,300,true);v.setUint16(270,200,true);
 const x=integrateCorpusFields(report,b),m=x.corpusAudit.memory;
 assert.equal(m.usedRanges,0);
 assert.deepEqual(m.invalidRanges,[{index:0,offset:226,lo:200,hi:100},{index:1,offset:268,lo:300,hi:200}]);
 for(const g of m.groups){assert.equal(g.good,0);assert.equal(g.invalid,2);assert.equal(g.state,'存在无效引用');}
 const bad=x.fields.filter(f=>typeof f.value==='string'&&f.value.includes('无效频段'));
 assert.equal(bad.length,4);assert(bad.every(f=>f.target===null&&f.size===4));
});
test('Mixed valid and reversed intervals preserve only valid timing coverage',()=>{
 const {b,report}=fixture();const v=new DataView(b.buffer);
 v.setUint16(268,300,true);v.setUint16(270,200,true);
 const m=integrateCorpusFields(report,b).corpusAudit.memory;
 assert.equal(m.usedRanges,1);assert.equal(m.invalidRanges.length,1);
 assert.equal(m.groups[0].good,1);assert.equal(m.groups[0].invalid,1);
 assert.equal(m.groups[0].state,'存在无效引用');
});
