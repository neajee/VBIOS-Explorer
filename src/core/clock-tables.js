// Pascal C v2 clock tables and P v2 memory clock records. No MMIO writes.
// Layouts: nvgpu bios.h/clk_prog.c and NVIDIA MemoryClockTable 0x11.
import {hex} from './format.js';
const SRC='NVIDIA nvgpu bios.h / clk_prog.c',MEM='NVIDIA Memory Clock Table 0x11';
const idx=v=>v===255?'N/A (0xFF)':'#'+v;
const s16=v=>(v<<16)>>16;
export function decodeClockTable(ctx,t,name,kind,limit){
 const {b,u16,u32,inside,add,registry}=ctx;
 const ok=(p,n=1)=>inside(p,n)&&p>=t&&p+n<=limit;
 const put=(k,v,p,n=1,ref=null,index=null)=>{const f=add('时钟配置','C v2 · '+name+' · '+k,v,p,n,'',null,SRC);if(ref)registry?.link(f,ref,index);};
 if(!ok(t,4)||b[t]!==0x10)return false;
 const [v,h,r,c]=b.subarray(t,t+4);
 let ss=0,sc=0,vs=0,vc=0;
 if(kind==='domain'){if(h<7||r<9)return false;}
 else{if(h<8||r<5||!ok(t,8))return false;[ss,sc,vs,vc]=b.subarray(t+4,t+8);if(sc&&ss<3||vc&&vs<2)return false;}
 const stride=r+ss*sc+vs*vc;if(!ok(t,h+c*stride))return false;
 registry?.register(kind==='domain'?'clock-domain':'clock-program',Array.from({length:c},(_,i)=>t+h+i*stride));
 put('表版本',hex(v,2),t);put('表头长度',h+' B',t+1);put('记录长度',r+' B',t+2);put('记录数量',c,t+3);
 if(kind==='domain'){put('时钟 HAL 编号',b[t+4],t+4);put('计数器采样周期',u16(t+5)+' ms',t+5,2);}
 else{put('从时钟记录数量',sc,t+5);put('VFE 关联记录数量',vc,t+7);}
 for(let i=0;i<c;i++){
  const p=t+h+i*stride,L='Entry '+i+' · ',f=(k,v,o,n=1,ref=null,index=null)=>put(L+k,v,p+o,n,ref,index);
  const flag=b[p];
  if(kind==='domain'){
   const ty=flag&31;f('时钟域类型',({0:'固定',1:'主时钟',2:'从时钟'})[ty]??hex(ty,2),0);
   if(ty===0)f('固定频率',u16(p+3)+' MHz',3,2);
   if(ty===1||ty===2){f('首个时钟编程索引',idx(b[p+1]),1,1,'clock-program',b[p+1]);f('末个时钟编程索引',idx(b[p+2]),2,1,'clock-program',b[p+2]);f('非噪声感知顺序',b[p+7]&15,7);f('噪声感知顺序',b[p+7]>>>4,7);f('强制非噪声感知顺序',(b[p+8]&1)?'启用':'禁用',8);}
   if(ty===1){f('最低超频偏移',s16(u16(p+3))+' MHz',3,2);f('最高超频偏移',s16(u16(p+5))+' MHz',5,2);}
   if(ty===2)f('主时钟域索引','#'+(b[p+3]&15),3,1,'clock-domain',b[p+3]&15);
  }else{
   const ty=flag&15,source=(flag>>>4)&7;
   f('编程类型',({0:'主时钟比例',1:'主时钟查表',2:'从时钟',15:'禁用'})[ty]??hex(ty,2),0);f('时钟源',({0:'PLL',1:'单一时钟源',2:'FLL'})[source]??hex(source,2),0);
   f('最高频率',u16(p+1)+' MHz',1,2);f('超频使能',(flag&128)?'启用':'禁用',0);
   if(source===0){f('PLL 索引',idx(b[p+3]),3);f('频率步进',b[p+4]+' MHz',4);}
   if(ty===0||ty===1){for(let j=0;j<sc;j++){const z=p+r+j*ss;if(b[z]===255){put(L+'从时钟 '+j+' · 时钟域索引','禁用 (0xFF)',z,1);put(L+'从时钟 '+j+' · 原始记录',ss+' B',z,ss);continue;}put(L+'从时钟 '+j+' · 时钟域索引',idx(b[z]),z,1,'clock-domain',b[z]);put(L+'从时钟 '+j+' · '+(ty===0?'比例编码':'频率'),ty===0?b[z+1]:(u16(z+1)&16383)+' MHz',z+1,ty===0?1:2);if(ty===0)put(L+'从时钟 '+j+' · 未确认字节',hex(b[z+2],2),z+2);put(L+'从时钟 '+j+' · 原始记录',ss+' B',z,ss);}
    for(let j=0;j<vc;j++){const z=p+r+sc*ss+j*vs;put(L+'电压轨 '+j+' · VFE 方程索引',idx(b[z]),z,1,'vfe-equation',b[z]);if(source===2)put(L+'电压轨 '+j+' · FLL 增益方程索引',idx(b[z+1]),z+1,1,'vfe-equation',b[z+1]);}
   }
  }
  f('完整记录',stride+' B',0,stride);
 }
 return true;
}
export function decodeMemoryClock(ctx,t,limit){
 const {b,u16,u32,inside,resolve,add}=ctx,ok=(p,n=1)=>p>=t&&p+n<=limit&&inside(p,n);
 if(!ok(t,6)||b[t]!==0x11)return false;
 const [v,h,r,s,m,c]=b.subarray(t,t+6),stride=r+s*m;
 if(h<26||r<20||(m&&s<11)||!ok(t,h+c*stride))return false;
 const put=(k,v,p,n=1,target=null,note='')=>add('显存配置','P v2 · 显存频率表 · '+k,v,p,n,note,target,MEM);
 const bytes=(p,n)=>Array.from(b.subarray(p,p+n),x=>x.toString(16).padStart(2,'0').toUpperCase()).join(' ');
 const reserved=(k,p,n)=>{if(n>0)put(k,bytes(p,n),p,n,null,'公开规范保留位/字节，不赋予物理语义');};
 put('表版本',hex(v,2),t);put('表头长度',h+' B',t+1);put('基础记录长度',r+' B',t+2);put('Strap 记录长度',s+' B',t+3);put('Strap 记录数量',m,t+4);put('频段数量',c,t+5);reserved('表头 · 保留字节',t+6,20);if(h>26)reserved('表头 · 未说明扩展',t+26,h-26);if(m&&s!==26)put('Strap 布局状态',s+' B',t+3,1,null,'公开规范为 26 B；仅展示实际存在且有依据的公共前缀');
 for(let i=0;i<c;i++){
  const p=t+h+i*stride,L='Entry '+i+' · ',a=u32(p+9),z=u32(p+13);
  put(L+'最低频率',(u16(p)&16383)+' MHz',p,2);put(L+'最高频率',(u16(p+2)&16383)+' MHz',p+2,2);
  for(const [k,shift,mask] of [['读取设置0',0,511],['写入设置0',9,511],['读取设置1',20,31]])put(L+'Config0 '+k,(a>>>shift)&mask,p+9,4);
  for(const [k,shift,mask] of [['读取设置0',0,15],['写入设置0',4,15],['读取设置1',8,15],['写入设置1',12,15],['读取设置2',16,15],['写入设置2',20,15],['时序设置0',24,255]])put(L+'Config1 '+k,(z>>>shift)&mask,p+13,4);
  reserved(L+'保留字节 +0x04',p+4,5);reserved(L+'保留字节 +0x11',p+17,3);if(r>20)reserved(L+'未说明扩展',p+20,r-20);put(L+'基础记录',r+' B',p,r);
  for(let j=0;j<m;j++){const q=p+r+j*s,S=L+'Strap '+j+' · ';put(S+'时序条目索引',idx(b[q]),q);put(S+'对齐模式',b[q+1]&128?'Pin':'Phase detector',q+1);put(S+'GDDR5 MRS7',b[q+8]&128?'启用':'禁用',q+8);put(S+'GDDR5X 内部 VrefC',b[q+10]&64?'50%':'70%',q+10);reserved(S+'保留字节 +0x02',q+2,6);reserved(S+'保留字节 +0x09',q+9,1);reserved(S+'保留字节 +0x0B',q+11,Math.min(s,26)-11);if(s>26)reserved(S+'未说明扩展',q+26,s-26);put(S+'完整记录',s+' B',q,s);}
 }
 return true;
}
