import test from 'node:test';import assert from 'node:assert/strict';import {overviewEntries,overviewSummary,differenceMetrics,sameClockLayout,pstateChart} from '../src/core/multi-overview.js';
const rom=(bytes,version)=>({name:version+'.rom',bytes:Uint8Array.from(bytes),report:{images:[],fields:[{group:'概览',key:'VBIOS 版本',value:version}]}});
test('A/C remain stable without B; missing power data stays missing',()=>{const a=rom([1,2],'A'),c=rom([1,3,4],'C'),e=overviewEntries({A:a,B:null,C:c});assert.deepEqual(e.map(x=>x.slot),['A','C']);assert.equal(e[1].tgp,null);assert.deepEqual(differenceMetrics(e),[{slot:'C',fields:1,bytes:2,range:3}]);assert.equal(sameClockLayout(e),false);});
test('summary has precisely four metrics and no inferred fields',()=>{assert.deepEqual(overviewSummary(rom([1],'v')),['v',undefined,undefined,'0.0 KiB']);});

test('P-State chart merges all states, keeps missing domains and duplicate records separate',()=>{
 const state=(code,clocks)=>({code,clocks}),clock=(domain,nominal)=>({domain,nominal});
 const entry=(slot,device,states)=>({slot,device,m:{scope:'GP104',states}});
 const a=entry('A',0x1b80,[state(15,[clock(0,100),clock(2,300),clock(8,3)]),state(10,[clock(1,500)]),state(10,[clock(1,600)])]);
 const b=entry('B',0x1b80,[state(15,[clock(0,200)]),state(7,[clock(3,900)])]);
 const c=pstateChart([a,b]);assert.equal(c.common,true);assert.deepEqual(c.groups.map(g=>g.key),['15:1','10:1','10:2','7:1']);assert.deepEqual(c.groups[0].series[0].points,[{domain:0,value:100},{domain:2,value:300}]);assert.equal(c.max,900);
 assert.deepEqual(pstateChart([a,{...b,device:0x1b81}]).lanes,[{slots:['A']},{slots:['B']}]);
 assert.deepEqual(pstateChart([]).groups,[]);
});
