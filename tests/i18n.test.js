import test from 'node:test';
import assert from 'node:assert/strict';
import {translateDescription} from '../src/i18n/descriptions.js';
import {tr,fieldValue} from '../src/i18n/index.js';
test('Description translations preserve technical meaning and numeric values',()=>{
 assert.equal(tr('zh','note'),'说明');
 assert.equal(tr('en','note'),'Description');
 assert.equal(translateDescription('en','简单 8-bit 加和，不验证数字签名'),'Simple 8-bit sum; does not verify digital signatures');
 assert.equal(translateDescription('en','实际长度 25 B（不含 NUL）；NUL 结尾'),'Actual length 25 B (excluding NUL)；NUL-terminated');
 assert.equal(translateDescription('en','不是显存颗粒数'),'Not the number of memory chips');
 assert.equal(translateDescription('zh','指向 ROM 数据'),'指向 ROM 数据');
 assert.equal(fieldValue('en',{group:'BIOS 信息',key:'板卡产品名称',value:'显卡 GP104'}),'显卡 GP104');
});
