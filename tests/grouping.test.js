import test from 'node:test';
import assert from 'node:assert/strict';
import {groupTables,groupRecords,tableIdentity} from '../src/core/grouping.js';
test('large tables group by table, record and token without dropping duplicates',()=>{
 const rows=[{group:'性能 / 功耗',key:'P v2 · 连续虚拟分档表',target:0x100,offset:0x20,value:'0x100'}];
 for(let i=0;i<150;i++)for(let j=0;j<10;j++)rows.push({group:'性能 / 功耗',key:'P v2 · 连续虚拟分档表 · Equation '+i+' · Param '+j,offset:0x100+i*24+j,value:'1'});
 rows.push(rows[1]);
 const g=groupTables(rows);assert.equal(g.length,1);assert.equal(g[0].offset,0x100);assert.equal(g[0].items.length,1502);assert.equal(groupRecords(g[0].items).length,151);
 assert.equal(g[0].items.at(-1).field,rows[1]);
});
test('memory records join their directory pointer even across report categories',()=>{
 const g=groupTables([{group:'性能 / 功耗',key:'P v2 · 显存时序微调表',target:100,value:'0x64'},{group:'显存配置',key:'P v2 · 显存时序 #3 · 控制字 timing[1]',offset:120,value:'1'}]);
 assert.equal(g.length,1);assert.equal(g[0].items[1].record,'Entry 3');
});
test('PCI images, DCB, GPIO, Falcon and strings have compact groups',()=>{
 for(const [key,group,title] of [['镜像 2 EFI Machine','PCI / UEFI','镜像 2'],['DCB Path 0 · DP lanes','显示接口','DCB'],['GPIO #31 · 功能','板卡配置','GPIO 引脚表'],['p v2 · Falcon #0 · Stored size','Falcon 微码','Falcon 微码目录'],['S v2 · 板卡产品名称','BIOS 信息','字符串']])assert.equal(tableIdentity({key,group}).title,title);
});
