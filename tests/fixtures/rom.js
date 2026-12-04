// Test-only binary fixture. Never import this module in production.
export function createTestROM(variant=0){let b=new Uint8Array(65536);const put=(o,a)=>b.set(a,o),w=(o,v)=>put(o,[v&255,v>>8&255]);put(0,[85,170,128]);w(0x18,0x40);put(0x40,[80,67,73,82]);w(0x44,0x10de);w(0x46,variant?0x1c03:0x1c07);w(0x4a,24);w(0x50,128);b[0x55]=128;w(0x36,0x400);put(0x100,[255,184,66,73,84,0,0,1,12,6,3,0]);b[0x10b]=(-b.slice(0x100,0x10c).reduce((a,x)=>a+x,0))&255;put(0x10c,[66,2,20,0,0,2,77,2,21,0,64,2,85,1,5,0,128,2]);put(0x200,[1,0,6,134,2]);put(0x240,[4,0,3,32,3]);put(0x320,[16,4,1,4,3,3,3,15]);put(0x280,[0,0,variant?0:2,0,0]);put(0x400,[0x41,27,2,8,0,0,0xcb,0xbd,0xdc,0x4e]);put(0x41b,[variant?6:15,1,0,0,0,0,0,0,14,0,0,0,0,0,0,0]);b[b.length-1]=(-b.reduce((a,x)=>a+x,0))&255;return b;}

// Synthetic GP104 BIT P geometry for browser chart regression, no real firmware.
export function createPstateROM(variant=0){
 const b=createTestROM(0),v=new DataView(b.buffer);v.setUint16(0x46,0x1b80,true);
 b[0x10a]=4;b[0x10b]=0;b[0x10b]=(-b.slice(0x100,0x10c).reduce((a,x)=>a+x,0))&255;
 b.set([80,2,156,0,0,6],0x11e);v.setUint32(0x600,0x800,true);
 b.set([0x50,10,3,3,6,9,0,0,0,0],0x800);
 for(let i=0;i<3;i++){const p=0x80a+i*57;b[p]=[15,10,7][i];for(let j=0;j<9;j++){const q=p+3+j*6;v.setUint16(q,j===8?1:200+i*100+j*50+variant*25,true);}}
 b[b.length-1]=0;b[b.length-1]=(-b.reduce((a,x)=>a+x,0))&255;return b;
}
