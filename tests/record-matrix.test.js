import test from 'node:test';
import assert from 'node:assert/strict';
import {recordMatrices} from '../src/core/record-matrix.js';
const it=(leaf,value)=>({leaf,field:{value}});
test('horizontal records preserve duplicate fields, sparse cells and separate record types',()=>{
 const rs=[{id:'Header',items:[it('version','16')]},{id:'Entry 0',items:[it('A','1'),it('A','2'),it('B','3')]},{id:'Entry 1',items:[it('B','4'),it('A','5')]},{id:'Variable 0',items:[it('A','6')]},{id:'Variable 1',items:[it('A','7')]}];
 const ms=recordMatrices(rs);assert.equal(ms.length,2);assert.equal(ms[0].rows.length,3);assert.equal(ms[0].rows[1].cells.has('Entry 1'),false);assert.equal(ms[0].rows[0].cells.get('Entry 1').field.value,'5');
 const filtered=recordMatrices(rs,f=>f.value==='2');assert.equal(filtered.length,1);assert.equal(filtered[0].rows[0].occurrence,1);assert.equal(filtered[0].columns.length,2);
});
test('large record matrices remain sparse and keep all record IDs',()=>{
 const rs=Array.from({length:2048},(_,i)=>({id:'Equation '+i,items:[it('A',String(i))]}));const [m]=recordMatrices(rs);assert.equal(m.columns.length,2048);assert.equal(m.rows.length,1);assert.equal(m.rows[0].cells.size,2048);
});
