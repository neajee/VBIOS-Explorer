import test from 'node:test';
import assert from 'node:assert/strict';
import {displayValue,displayName} from '../src/core/display-values.js';
const f=(key,value,extra={})=>({key,value,...extra});
test('Display quantities without inventing units or altering identifiers',()=>{
 assert.equal(displayValue('zh',f('Record count','0x01')),'1');
 assert.equal(displayValue('zh',f('Boot voltage','800000 µV (800.000 mV)')),'800 mV');
 assert.equal(displayValue('zh',f('Table version','0x10')),'0x10');
 assert.equal(displayValue('zh',f('Feature mask','0x00000010')),'0x00000010');
 assert.equal(displayValue('zh',f('Unknown +0x04','0xFFFFFFFF')),'4294967295 （原始整数）');
 assert.equal(displayValue('zh',f('风扇测试表','0x000201E1',{target:0x313e1})),'已定位');
 assert.equal(displayValue('en',f('风扇测试表','0x000201E1',{target:0x313e1}),{pointerLabel:false}),'0x000201E1');
 assert.equal(displayName('zh','Header size'),'表头长度');
});
