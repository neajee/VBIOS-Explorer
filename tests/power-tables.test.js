import test from 'node:test';
import assert from 'node:assert/strict';
import {decodePowerSubtable} from '../src/core/power-tables.js';
import {createRecordRegistry} from '../src/core/record-references.js';
import {parseROM} from '../src/core/parser.js';
import {createTestROM} from './fixtures/rom.js';
function fixture(slot,bytes,limit=bytes.length){
 const b=Uint8Array.from(bytes),view=new DataView(b.buffer),fields=[];
 const ctx={b,ok:(p,n=1)=>p>=0&&p+n<=b.length,u16:p=>view.getUint16(p,true),u32:p=>view.getUint32(p,true),add:(g,k,v,o,s,n,t,src)=>fields.push({k,v,o,s,n,src})};
 const result=decodePowerSubtable(ctx,slot,0,'Test',limit);
 return {result,fields,get:k=>fields.find(f=>f.k.endsWith(' · '+k))?.v};
}
test('thermal policy 1/32 degree and fan curve fields',()=>{
 const x=new Uint8Array(26);x.set([16,4,22,1]);const v=new DataView(x.buffer);v.setUint16(6,94*32,true);v.setUint16(8,57*32,true);v.setUint16(10,94*32,true);v.setUint16(12,200,true);
 const a=fixture(0x50,x);assert.equal(a.get('Temperature T0'),'94.00 °C');assert.equal(a.get('Sampling interval'),'200 ms');
 const y=new Uint8Array(37);y.set([16,4,33,1]);y[21]=30;new DataView(y.buffer).setUint16(25,50*32,true);new DataView(y.buffer).setUint16(27,1200,true);
 const f=fixture(0x5c,y);assert.equal(f.get('Curve 0 duty'),'30%');assert.equal(f.get('Curve 0 temperature'),'50.00 °C');assert.equal(f.get('Curve 0 speed'),'1200 RPM');
});
test('rail and PSV device decode microvolts and equation references',()=>{
 const x=new Uint8Array(17);x.set([16,5,12,1,0]);new DataView(x.buffer).setUint32(5,800000,true);x[9]=3;
 const a=fixture(0x68,x);assert.equal(a.get('Boot voltage'),'800000 µV (800.000 mV)');assert.equal(a.get('Reliability limit equation index'),'#3');
 const y=new Uint8Array(28);y.set([16,4,24,1,2,1]);new DataView(y.buffer).setUint32(12,700000,true);assert.equal(fixture(0x6c,y).get('Minimum voltage'),'700000 µV (700.000 mV)');
});
test('low power MS features are explicit flags, not measured state',()=>{
 const x=Uint8Array.from([16,7,8,1,0,100,0,45,0,0,0,1,0,2,0]);const a=fixture(0x84,x);assert.equal(a.get('MS clock gating'),'Enabled (1)');assert.equal(a.get('MS RPPG'),'Enabled (1)');assert.equal(a.get('Idle threshold'),'100 µs');
});
test('unknown version and cross-table boundary reject record decode',()=>{
 const a=fixture(0x68,[17,5,7,1,0,0,0,0,0,0,0,0]);assert.equal(a.result,false);assert.equal(a.get('Boot voltage'),undefined);
 assert.equal(fixture(0x68,[16,5,7,1,0,0,0,0,0,0,0,0],10).result,false);
});
test('known but unmapped low power structure preserves bounded records',()=>{const a=fixture(0x78,[16,4,3,2,1,2,3,4,5,6]);assert.equal(a.result,true);assert.equal(a.get('Record count'),2);assert.equal(a.fields.filter(f=>f.k.endsWith(' · Record')).length,2);});
test('P token integrates thermal fields with exact file offset',()=>{
 const b=createTestROM(),v=new DataView(b.buffer);b[0x10a]=4;b[0x10b]=0;b[0x10b]=(-b.slice(0x100,0x10c).reduce((a,x)=>a+x,0))&255;b.set([80,2,0x9c,0,0,5],0x11e);v.setUint32(0x550,0x700,true);b.set([16,4,22,1],0x700);v.setUint16(0x706,80*32,true);const r=parseROM(b);const f=r.fields.find(x=>x.key.endsWith('温度策略表 · Entry 0 · Temperature T0'));assert.equal(f?.value,'80.00 °C');assert.equal(f.offset,0x706);
});

test('typed links resolve independently of labels; absent and disabled targets remain unlinked',()=>{
 const registry=createRecordRegistry((p,n)=>p>=0&&p+n<=128),a={key:'renamed'},b={},c={};registry.link(a,'vfe-equation',1);registry.link(b,'vfe-equation',255);registry.link(c,'vfe-equation',2);registry.register('vfe-equation',[8,32,null]);registry.resolve();assert.equal(a.target,32);assert.equal(b.reference.state,'unconfigured');assert.equal(c.reference.state,'invalid');
});
test('class schemas remove generic overlapping data interpretations',()=>{
 const s=new Uint8Array(29);s.set([32,8,21,1,0,0,0,0,1]);const a=fixture(0x28,s);assert.equal(a.get('Class parameter'),undefined);assert.equal(a.get('Sensor parameter 0'),undefined);
 const d=new Uint8Array(28);d.set([16,4,24,1,2]);const f=fixture(0x6c,d);assert.equal(f.get('Param 0'),undefined);assert.equal(f.fields.find(x=>x.k.endsWith('Minimum voltage')).s,3);
 const p=new Uint8Array(14);p.set([16,5,9,1,0,2]);assert.equal(fixture(0x70,p).get('Param 0'),undefined);
});
test('0x40 voltage records remain raw; signed VID ladder is derived separately',()=>{
 const b=createTestROM(),v=new DataView(b.buffer);b[0x10a]=4;b[0x10b]=0;b[0x10b]=(-b.slice(0x100,0x10c).reduce((a,x)=>a+x,0))&255;b.set([80,2,156,0,0,5],0x11e);v.setUint32(0x50c,0x700,true);b.set([0x40,18,2,2],0x700);v.setUint32(0x704,1000000,true);v.setInt16(0x708,-10000,true);b[0x70b]=3;b.set([1,2,3,4],0x712);
 const r=parseROM(b),get=k=>r.fields.find(f=>f.key.endsWith(' · '+k));assert.equal(get('步进').value,'-10000 µV');assert.equal(get('电压原始记录 0').value,'2 B');assert.equal(get('电压原始记录 1').offset,0x714);assert.equal(get('计算 VID 3').value,'970.0 mV');assert.equal(get('电压档 0'),undefined);
});

test('ICCSENSE links DCB device by typed index and decodes only bounded supported channels',()=>{
 const b=createTestROM(),v=new DataView(b.buffer);b[0x10a]=4;b[0x10b]=0;b[0x10b]=(-b.slice(0x100,0x10c).reduce((a,x)=>a+x,0))&255;b.set([80,2,156,0,0,5],0x11e);v.setUint32(0x528,0x700,true);
 b.set([0x10,4,11,1,0,0xf8,0,5,0,6,64,7,0,0x34,0x12],0x700);
 v.setUint16(0x412,0x900,true);b.set([0x40,4,1,3,0x4e,0x80,0],0x900);
 const r=parseROM(b),get=k=>r.fields.find(f=>f.key.endsWith(' · '+k));const ref=get('外部设备索引');assert.equal(ref.target,0x904);assert.equal(ref.reference.kind,'external-device');assert.equal(get('通道 0 · 采样电阻').value,'5 mΩ');assert.equal(get('通道 1 · 使能').value,'关闭');assert.equal(get('通道 2 · 采样电阻').value,'7 mΩ');assert.equal(get('配置编码').value,'4660');
 b[0x904]=2;assert.equal(parseROM(b).fields.filter(f=>f.key.endsWith('采样电阻')).length,0);
});
