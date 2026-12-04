import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeFalconPreview} from '../src/core/falcon-disasm.js';
import {integrateFalconCode} from '../src/core/falcon-code-inventory.js';
test('FUC5 variable width mov and return with strict boundary',()=>{
 const b=Uint8Array.from([0x40,0x00,0xa0,0xd1,1,0,0,0,0xf8,0]);
 const r=decodeFalconPreview(b,0,b.length);assert.equal(r.status,'complete');assert.deepEqual(r.instructions.map(x=>x.size),[3,5,2]);assert.equal(r.instructions[0].mnemonic,'mov');assert.equal(r.instructions[0].operands,'$r0, -24576');assert.equal(r.instructions[2].mnemonic,'ret');
 assert.equal(decodeFalconPreview(b,0,2).status,'truncated');assert.equal(decodeFalconPreview(b,0,b.length,1).status,'budget');
});
test('unknown opcode does not resynchronize or read past input',()=>{
 const r=decodeFalconPreview(Uint8Array.from([0xbe,0,0,0,0xf8,0]),0,6);assert.equal(r.status,'unknown-opcode');assert.equal(r.instructions.length,0);
});
test('unknown version only exposes bounded descriptor, no fabricated code',()=>{
 const b=new Uint8Array(256),v=new DataView(b.buffer);v.setUint32(32,0x00500601,true);
 const report={images:[{type:224,base:0,length:b.length}],fields:[{key:'p v2 · Falcon #0 · 逻辑描述符偏移',target:32}]};
 const r=integrateFalconCode(report,b);assert.equal(r.falconCodeAudit[0].status,'unknown-descriptor');assert.equal(r.falconCodeAudit[0].descriptorSize,80);assert.equal(r.fields.length,3);
});

test('optional crypto mnemonic feature and padding stop are explicit',()=>{
 const b=Uint8Array.from([0xf4,0x3c,2,0xf8,0,0,0,0]);
 assert.equal(decodeFalconPreview(b,0,b.length).status,'unknown-opcode');
 const r=decodeFalconPreview(b,0,b.length,128,{crypto:true});
 assert.equal(r.instructions[0].mnemonic,'cxset');assert.equal(r.instructions[1].mnemonic,'ret');assert.equal(r.status,'zero-tail');assert.equal(r.consumed,5);
});
