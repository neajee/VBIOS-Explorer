import test from 'node:test';
import assert from 'node:assert/strict';
import {automaticCurves,imageSegments,overviewModel} from '../src/core/overview-model.js';
test('image visualization retains prefix, gaps and tail without overlapping lengths',()=>{
 const s=imageSegments([{base:20,length:30,type:0},{base:35,length:10,type:3},{base:70,length:20,type:3}],100);
 assert.deepEqual(s.map(x=>[x.base,x.length,x.type]),[[0,20,null],[20,30,0],[50,20,null],[70,20,3],[90,10,null]]);
 assert.equal(s.reduce((a,b)=>a+b.length,0),100);
});
test('automatic curves use single explicit sweep only; never assume fixed scale or additional fuse inputs',()=>{
 const v={id:0,type:3,min:0,max:100},e={id:0,type:1,variable:0,next:255,flags:0,unit:2,min:0,max:2000000,coefficients:[1000000,-1000,0],children:[]};
 const m={variables:[v],equations:[e,{...e,id:1,type:4},{...e,id:2},{...e,id:3,next:1}]};
 const c=automaticCurves(m);assert.equal(c.length,1);assert.equal(c[0].points[0].y,1000);assert.equal(c[0].points.at(-1).y,900);assert.equal(c[0].xUnit,'°C');
});
test('legacy ROM with no power tables still has usable visual summary',()=>{
 const m=overviewModel({fields:[{group:'PCI / UEFI',key:'PCI ID',value:'10de'}],images:[{base:0,length:64,type:0}]},new Uint8Array(64));
 assert.equal(m.distribution[0].value,1);assert.equal(m.segments.length,1);assert.deepEqual(m.curves,[]);
});
