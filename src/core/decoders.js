// Version-aware ROM subtable decoders, migrated from v3.1.
import {hex} from './format.js';
import {decodePowerSubtable} from './power-tables.js';
import {decodeClockTable,decodeMemoryClock} from './clock-tables.js';
/* Version-aware BIT decoder. Read-only; no script execution. */
const perfNames=['性能状态表','显存频率表','显存时序微调表','功耗控制表','温度控制表','温度传感器表','散热器表','性能初始化脚本','连续虚拟分档表','Ventura 表','功率传感器表','功耗策略表','P-State 时钟范围表','电压频率表','虚拟 P-State 表','功耗拓扑表','漏电功耗表','性能测试规范表','温度通道表','温度校正表','温度策略表','P-State 显存频率表','风扇散热器表','风扇策略表','电流变化率 DI/DT 表','风扇测试表','电压轨表','电压设备表','电压策略表','低功耗总表','PCIe 低功耗表','PCIe 平台低功耗表','图形引擎低功耗表','显存系统低功耗表','显示引擎低功耗表','GC6 低功耗表','PSI 低功耗表','温度监测表','超频表','NVLink 低功耗表'];
const BIT_SOURCE='NVIDIA BIT 公开规范';
// ROM text is NUL-terminated; normalize display only, never modify bytes.
function decodeRomText(bytes){
 let encoding='ASCII',text;
 if(bytes.every(n=>n<128)){text=new TextDecoder('utf-8').decode(bytes);}
 else {try{text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);encoding='UTF-8（校验通过）';}
 catch{encoding='未知单字节编码（保留原始字节）';text=Array.from(bytes,n=>n<128?String.fromCharCode(n):'\\x'+n.toString(16).padStart(2,'0').toUpperCase()).join('');}}
 const lineCount=(text.match(/\r\n|\r|\n/g)||[]).length;
 // Strip only terminal line breaks; retain embedded lines and other characters.
 text=text.replace(/\r\n|\r/g,'\n').replace(/\n+$/,'');
 text=text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/g,c=>'\\x'+c.charCodeAt(0).toString(16).padStart(2,'0').toUpperCase());
 return {text,encoding,lineCount};
}

/* Additional offline decoders. Layout references: NVIDIA BIT spec and Nouveau
 * nvkm/subdev/bios/{rammap,timing,M0205,M0209,pll,iccsense,gpio,i2c,conn,extdev,init}.c.
 * Only known layouts are interpreted; private bit fields retain their source names.
 */
const EXT_SRC='Nouveau bios/';
function extraDecoders(ctx,emit){
 const {b,u16,u32,origin,warn}=ctx,ok=ctx.inside??ctx.ok,resolve=ctx.resolve??(a=>origin+a);
 const out=(g,k,v,p,s,n,src,t=null)=>emit(g,k,v,p,s,n,EXT_SRC+src,t);
 const fail=(g,k,t,src)=>out(g,k,ok(t)?`不支持或损坏（版本 ${hex(b[t],2)}）`:'超出 ROM',t,ok(t)?1:0,'未通过版本/长度校验，不推测字段',src);
 function shape(t,versions,order,minH,minR,src,g,k){
  if(!ok(t,4)||!versions.includes(b[t])){fail(g,k,t,src);return null;}
  const h=b[t+1],r=b[t+order[0]],c=b[t+order[1]];
  if(h<minH||r<minR||!ok(t,h+r*c)){fail(g,k,t,src);return null;}
  out(g,k,`版本 ${hex(b[t],2)} · ${c} 条`,t,h,`表头 ${h} B；记录 ${r} B`,src);return {h,r,c,v:b[t]};
 }
 function nested(t,kind){const g='显存配置',src=kind+'.c',v=b[t],m9=kind==='M0209',m5=kind==='M0205',tim=kind==='timing',ram=kind==='rammap';
  const name=({M0205:'显存配置 M0205',M0209:'显存位域 M0209',timing:'显存时序',rammap:'显存频率 / Strap'})[kind];
  if(!ok(t,tim&&v===0x10?4:6)||!(tim?[0x10,0x20]:ram?[0x10]:[0x10]).includes(v)){fail(g,name,t,src);return;}
  const old=tim&&v===0x10,h=b[t+1],r=b[t+(old?3:2)],s=old?0:b[t+3],m=old?0:m9?1:b[t+4],c=b[t+(old?2:m9?4:5)],stride=r+m*s;
  if(h<(m5?8:m9?5:old?4:6)||r<(ram||m9?4:1)||(m&&!s)||!ok(t,h+c*stride)){fail(g,name,t,src);return;}
  out(g,name,`${hex(v,2)} · ${c} 条 · 每条 ${m} 个子项`,t,h,`基础记录 ${r} B，子项 ${s} B`,src);
  if(m5)out(g,name+' · 频率字段',u16(t+6),t+6,2,'Nouveau freq；未独立确认单位与使用场景',src);
  for(let i=0;i<c;i++){
   const e=t+h+i*stride,L=`${name} #${i} · `;
   const f=(x,w,k,fmt=x=>x,n='')=>{if(x+w<=r)out(g,L+k,fmt(w===1?b[e+x]:w===2?u16(e+x):u32(e+x)),e+x,w,n,src);};
   if(ram){f(0,2,'最低频率',x=>x+' MHz');f(2,2,'最高频率',x=>x+' MHz');}
   if(tim&&v===0x10){for(const [x,k] of [[0,'tWR 写恢复'],[1,'tWTR 写转读'],[2,'CL 读延迟'],[3,'tRC 行周期'],[5,'tRFC 刷新周期'],[7,'tRAS 行激活'],[9,'tRP 预充电'],[10,'tRCDRD 激活到读'],[11,'tRCDWR 激活到写'],[12,'tRRD 行间隔'],[19,'CWL 写延迟']])f(x,1,k,x=>x+' 周期','固件时序编码，非实测');f(14,1,'ODT 终端电阻编码',x=>x&7,'编码不是欧姆值');}
   if(tim&&v===0x20){for(let j=0;j<11;j++)f(j*4,4,`控制字 timing[${j}]`,x=>hex(x,8),'公开代码未给出完整物理时序映射，不当作 CL 等周期');for(const [x,w,shift,mask] of [[44,2,0,63],[44,2,6,127],[46,1,0,3],[46,1,4,3],[46,1,6,3],[47,1,0,3],[48,1,0,7],[48,1,3,31],[49,2,0,7],[49,2,3,15],[49,2,7,15],[49,2,11,1],[49,2,12,7]])f(x,w,`位域 +${hex(x,2)} bit ${shift}`,x=>(x>>>shift)&mask,'Nouveau 原始位域；物理意义未确认');}
   if(m5)f(0,1,'配置类型',x=>x&15,'类型编号，非显存型号');
   if(m9){f(0,1,'每个值的位宽',x=>x&63);f(1,1,'重复周期（modulo）');f(0,1,'标志 bit6',x=>(x>>6)&1);f(2,1,'标志 bit6',x=>(x>>6)&1);f(2,1,'低三位',x=>x&7);f(3,1,'参数 v03');}
   for(let j=0;j<m&&i*m+j<2048;j++){
    const z=e+r+j*s,SL=L+`配置 ${j} · `;
    if(ram){const x=v===0x10?1:0;if(x<s)out(g,SL+'时序条目索引',b[z+x]===255?'0xFF · 无指定时序':`#${b[z+x]}`,z+x,1,'关联 BIT P +0x08 的时序表（非时序值）',src);if(v===0x10&&s>=5){out(g,SL+'DLL 关闭',(b[z+2]&64)?'是':'否',z+2,1,'配置标志',src);out(g,SL+'FBVDDQ 标志',(b[z+4]>>3)&1,z+4,1,'不代表电压数值',src);}}
    if(m5)out(g,SL+'配置数据',b[z],z,1,'Nouveau data 字段；用途未确认',src);
    if(m9){const bits=b[e]&63,mod=b[e+1];if(bits>=1&&bits<=32&&mod&&bits*mod<=s*8){const vals=[];for(let a=0;a<Math.min(mod,64);a++){let x=0n;for(let bit=0;bit<bits;bit++){const pos=a*bits+bit;x|=BigInt((b[z+(pos>>3)]>>(pos&7))&1)<<BigInt(bit);}vals.push(x.toString());}out(g,SL+'解包数值',vals.join(', '),z,s,'按 bits/modulo 解包，具体电气含义未公开',src);}else out(g,SL+'解包状态','无法解包',z,s,'位宽、周期或长度不合法',src);}
   }
  }if(c*m>2048)warn(name+' 子项展示限制 2048 项');
 }
 function pll(t){const g='时钟配置',src='pll.c',q=shape(t,[0x40,0x50],[2,3],4,b[t]===0x40?11:19,src,g,'PLL 锁相环限制');if(!q)return;for(let i=0;i<q.c;i++){let e=t+q.h+i*q.r,L=`PLL #${i} · `;out(g,L+'类型编码',hex(b[e],2),e,1,'时钟域编号；不强行映射至核心/显存',src);let z=e+5;if(q.v===0x40){z=resolve(u16(e+1));if(!ok(z,14)){fail(g,L+'限制数据',z,src);continue;}out(g,L+'寄存器 MMIO',hex(u32(e+3),8),e+3,4,'GPU 寄存器地址，不是文件偏移',src);}out(g,L+'参考时钟',u16(e+(q.v===0x40?9:1))+' MHz',e+(q.v===0x40?9:1),2,'PLL 输入基准，不是 GPU 当前频率',src);for(let j=0;j<4;j++)out(g,L+['VCO 最低频率','VCO 最高频率','输入最低频率','输入最高频率'][j],u16(z+j*2)+' MHz',z+j*2,2,'PLL 允许范围',src);for(let j=0;j<6;j++)out(g,L+['M 最小','M 最大','N 最小','N 最大','P 最小','P 最大'][j],b[z+8+j],z+8+j,1,'分频/倍频参数范围',src);}}
 function icc(t,upper){const g='功耗预算',src='iccsense.c';if(!ok(t,4)||t+b[t+1]+b[t+2]*b[t+3]>upper){fail(g,'电流检测 ICCSENSE',t,src);return;}const q=shape(t,[0x10,0x20],[2,3],4,b[t]===0x10?3:5,src,g,'电流检测 ICCSENSE');if(!q)return;for(let i=0;i<q.c;i++){const e=t+q.h+i*q.r,L=`电流检测 #${i} · `,old=q.v===0x10;out(g,L+'检测模式',old?Number((b[e+1]&248)===248):b[e],e+(old?1:0),1,'模式编号，非电流大小',src);const device=b[e+(old?2:1)];const f=out(g,L+'外部设备索引',`#${device}`,e+(old?2:1),1,'关联 DCB 外部设备表',src);ctx.registry?.link(f,'external-device',device);ctx.registry?.icc.push({offset:e,length:q.r,start:old?3:5,device,prefix:ctx.iccPrefix+L});}}
 return {nested,pll,icc};
}
function decodeBoardTables(ctx,dcb,h){const {b,u16,u32,origin,inside,add,warn}=ctx,G='板卡配置',resolve=ctx.resolve??(a=>origin+a);const devices=[];
 const put=(k,v,p,s,n,src)=>add(G,k,v,p,s,n,null,EXT_SRC+src);
 const walk=(x,name,versions,min,fn,src)=>{if(x+2>h)return;const ptr=u16(dcb+x);if(!ptr)return;const t=resolve(ptr);if(!inside(t,4)||!versions.includes(b[t])){warn(name+' 版本未知或越界');return;}const hd=b[t+1],c=b[t+2],r=b[t+3];if(hd<4||r<(src==='gpio.c'?(b[t]===0x30?2:b[t]===0x41?5:4):min)||!inside(t,hd+c*r)){warn(name+' 长度异常');return;}put(name,`${hex(b[t],2)} · ${c} 条`,t,hd,`记录长度 ${r} B`,src);for(let i=0;i<c;i++)fn(t+hd+i*r,r,i,b[t]);};
 if(b[dcb]===0x42)return devices;
 walk(4,'I²C / AUX 通信表',[0x40,0x41],4,(e,r,i,v)=>{const a=u32(e),L=`通信 #${i} · `;if(v===0x41){const fmt=x=>x===31?'未使用':`通道 ${x}`;put(L+'I²C',fmt(a&31),e,2,'用于板载控制芯片 / DDC','i2c.c');put(L+'DP AUX',fmt((a>>>5)&31),e,2,'DisplayPort 辅助通道','i2c.c');}else put(L+'控制类型 / 参数',`${hex(b[e+3],2)} / ${hex(a&0xffffff,6)}`,e,4,'旧版控制编码','i2c.c');},'i2c.c');
 walk(10,'GPIO 引脚表',[0x30,0x40,0x41],2,(e,r,i,v)=>{
  const a=v===0x30?u16(e):u32(e),old=v===0x30,fn=old?(a>>>5)&63:(a>>>8)&255,line=a&(v===0x41?63:31);
  const l0=old?(a>>>11)&3:v===0x41?(b[e+4]>>>4)&3:(a>>>27)&3,l1=old?(a>>>13)&3:v===0x41?b[e+4]>>>6:(a>>>29)&3;
  const names={1:'面板电源',9:'风扇控制',0x10:'外部电源事件',0x3d:'风扇测速',0x4c:'电源告警',0x79:'外部电源不足',0x84:'Logo LED PWM',255:'未使用'};
  put(`GPIO #${i} · 功能`,`${names[fn]||'功能编码'} (${hex(fn,2)}) · 引脚 ${line}`,e,r,'ROM 声明，不证明 PCB 实际连接','gpio.c');
  put(`GPIO #${i} · 逻辑映射`,`${l0} / ${l1}`,e,r,'逻辑 0 / 1 的编码','gpio.c');
  put(`GPIO #${i} · Parameter bit`,old?(a>>>15)&1:a>>>31,e,old?2:4,'Nouveau param；用途依功能而定','gpio.c');
 },'gpio.c');
 walk(18,'外部 I²C 设备表',[0x30,0x40,0x41],3,(e,r,i)=>{const ty=b[e],names={2:'LM89 温度传感器',0x40:'VT1103M',0x41:'PX3540',0x42:'VT1105M',0x4c:'INA219 电流检测',0x4d:'INA209 电流检测',0x4e:'INA3221 三通道电流检测',0x70:'ADT7473 / LM64',0x90:'HDCP EEPROM',255:'未使用'};devices[i]={type:ty,offset:e};put(`外部设备 #${i}`,`${names[ty]||'未知设备'} (${hex(ty,2)})`,e,1,'板卡配置，不证明实物存在','extdev.c');put(`外部设备 #${i} · 地址 / 总线`,`${hex(b[e+1],2)} / ${b[e+2]>>4&1}`,e+1,2,'原始 I²C 地址编码，未假设 7 位或 8 位格式','extdev.c');},'extdev.c');
 walk(20,'物理显示接口表',[0x30,0x40],2,(e,r,i)=>{const ty=b[e],nm={0:'VGA',0x30:'DVI-I',0x31:'DVI-D',0x40:'LVDS',0x45:'TMDS',0x46:'DisplayPort',0x61:'HDMI（Nouveau 枚举）'};put(`接口 #${i}`,`${nm[ty]||'接口编码'} (${hex(ty,2)})`,e,1,'固件声明，不能确定接口是否焊接','conn.c');put(`接口 #${i} · 位置编码`,b[e+1]&15,e+1,1,'连接器位置编号','conn.c');},'conn.c');return devices;
}

function decodeToken(ctx,id,v,o,len){
 const {b,u16,u32,inside,origin,add,warn}=ctx,ok=inside,resolve=ctx.resolve??(a=>origin+a),limit=ctx.limit??(()=>b.length);
 const group=({B:'BIOS 信息',S:'BIOS 信息',M:'显存配置',C:'时钟配置',P:'性能 / 功耗',I:'初始化 / Falcon',p:'初始化 / Falcon',V:'显存配置',u:'PCI / UEFI',x:'板卡配置',i:'板卡配置','2':'板卡配置',A:'显示接口',D:'显示接口',L:'显示接口',T:'显示接口',U:'显示接口',d:'显示接口',R:'板卡配置'})[id]||'未解码数据';
 const g=group, used=new Uint8Array(len), prefix=`${id} v${v} · `;
 const extra=extraDecoders({...ctx,iccPrefix:prefix},(G,k,val,pp,sz,note,source,target)=>add(G,prefix+k,val,pp,sz,note,target,source));
 const has=(x,w)=>x>=0&&x+w<=len;
 const mark=(x,w)=>used.fill(1,x,x+w);
 const emit=(k,val,p,s,note='',target=null,source=BIT_SOURCE)=>add(g,prefix+k,val,p,s,note,target,source);
 const raw=(p,s)=>Array.from(b.subarray(p,p+s),x=>x.toString(16).padStart(2,'0').toUpperCase()).join(' ');
 const read=(p,w)=>w===1?b[p]:w===2?u16(p):w===4?u32(p):null;
 function field(x,w,k,note='',fmt=null,source=BIT_SOURCE){if(!has(x,w))return null;mark(x,w);const p=o+x,val=read(p,w);emit(k,fmt?fmt(val):val===null?raw(p,w):`${val} (${hex(val,w*2)})`,p,w,note,null,source);return val;}
 function flag(x,bit,k,note='',source=BIT_SOURCE){if(has(x,1)){mark(x,1);emit(k,(b[o+x]>>bit)&1?'1 · 置位':'0 · 未置位',o+x,1,`bit ${bit} · ${note}`,null,source);}}
 function ptr(x,w,k,note='',fn=null,source=BIT_SOURCE){if(!has(x,w))return null;mark(x,w);const p=o+x,val=read(p,w),t=resolve(val),valid=val!==0&&inside(t);emit(k,val?hex(val,w*2):'NULL',p,w,(val?(valid?'指向文件内数据；子表结构须另行验证':'目标超出文件'):'未配置')+(note?'；'+note:''),valid?t:null,source);if(valid&&fn)fn(t,k);return valid?t:null;}
 const ptrs=(names,w=2,start=0)=>names.forEach((k,j)=>ptr(start+j*w,w,k));
 function memoryType(t){const src='Nouveau M0203 / Envytools';if(!inside(t,4)||b[t]!==0x10){emit('显存信息表 · 版本',ok(t)?hex(b[t],2):'不可读取',t,1,'未支持或超出 Legacy 范围',null,src);return;}const h=b[t+1],r=b[t+2],c=b[t+3];if(h<4||r<1||!inside(t,h+r*c)){warn('显存信息表长度非法');return;}emit('显存信息表',`版本 0x10 · ${c} 条`,t,h,`表头 ${h} B；记录 ${r} B`,null,src);for(let j=0;j<c;j++){const p=t+h+r*j;emit(`显存配置 ${j} · 类型`,({0:'DDR2',1:'DDR3',2:'GDDR3',3:'GDDR5',6:'HBM2',8:'GDDR5X',9:'GDDR6',15:'跳过'})[b[p]&15]||`未知编码 ${hex(b[p]&15,1)}`,p,1,`低四位编码；候选配置而非实测；原始记录 ${raw(p,r)}`,null,src);}}

 if(id==='2'&&v===1)ptrs(['I²C 脚本表','外部硬件监控初始化脚本']);
 if(id==='A'&&v===1){ptr(0,2,'DAC 数据表');field(2,1,'DAC 标志');flag(2,0,'DAC 休眠支持');}
 if(id==='B'&&[1,2].includes(v)){
  if(has(0,5)){mark(0,5);let ver=[b[o+3],b[o+2],b[o+1],b[o],b[o+4]].map(x=>x.toString(16).padStart(2,'0').toUpperCase()).join('.');emit('固件版本',ver,o,5);add('概览','VBIOS 版本',ver,o,5,'BIT B 二进制版本',null,BIT_SOURCE);}
  field(5,1,'构建校验字节');field(6,2,'POST 回调掩码');field(8,2,'系统回调掩码');
  if(v===1){field(10,2,'板卡 ID');field(12,2,'启动消息帧数');field(14,3,'修改日期原始值');}
  else{field(10,2,'启动消息帧数');field(12,4,'保留字段','未赋予含义');field(16,1,'POST 最大显示头数');field(17,1,'显存容量报告方式','影响容量显示方式，不决定实际容量');field(18,1,'水平缩放系数');field(19,1,'垂直缩放系数');ptr(20,2,'数据范围表');ptr(22,2,'ROMpacks 表');ptr(24,2,'已应用 ROMpack 索引表');field(26,1,'ROMpack 最大索引数量');field(27,1,'已应用 ROMpack 数量');field(28,1,'外部模块标志');flag(28,1,'无显示协处理器构建标志','固件声明，不证明硬件状态');ptr(29,4,'压缩信息表');}
 }
 if(id==='C'&&v===2){ptr(0,4,'PLL 锁相环信息表','PLL 频率限制',extra.pll);ptr(4,4,'VBE 模式像素时钟表');ptr(8,4,'时钟域表','',t=>decodeClockTable(ctx,t,'时钟域表','domain',limit(t)));ptr(12,4,'时钟编程表','',t=>decodeClockTable(ctx,t,'时钟编程表','program',limit(t)));ptrs(['NAFLL 表','ADC 表','频率控制器表'],4,16);}
 if(id==='C'&&v===1){ptr(0,4,'PLL 寄存器表');ptr(4,4,'时钟切换脚本');ptr(8,2,'PLL 信息表','PLL 频率限制',extra.pll);ptr(10,4,'固定频率表');ptr(14,2,'FIFO 表');ptr(16,2,'抗噪 PLL 表');}
 if(id==='D'&&v===1)ptrs(['面板 VESA 时序表','平板显示器内部配置表']);
 if(id==='I'&&v===1){ptr(0,2,'设备初始化脚本表','静态解码，不执行',t=>{for(let i=0;i<64&&inside(t+i*2,2);i++){const d=u16(t+i*2);if(!d)break;let e=resolve(d);emit(`脚本 #${i}`,inside(e)?'初始化脚本':'无效位置',t+i*2,2,'脚本入口',inside(e)?e:null,'Nouveau bios/init.c');if(!inside(e))break;for(let j=0;j<128&&inside(e);j++){const op=b[e],sz=({0x71:1,0x74:3,0x75:2,0x76:2,0x7a:9})[op];if(!sz||!inside(e,sz)){emit(`脚本 #${i} · 指令 ${j}`,`停止：未支持操作码 ${hex(op,2)}`,e,1,'不猜测长度，防止后续错位',null,'Nouveau bios/init.c');break;}const val=op===0x71?'结束脚本':op===0x74?`等待 ${u16(e+1)} µs`:op===0x75||op===0x76?`检查${op===0x76?' I/O ':''}条件 #${b[e+1]}`:`寄存器 ${hex(u32(e+1),8)} ← ${hex(u32(e+5),8)}`;emit(`脚本 #${i} · 指令 ${j}`,val,e,sz,'静态声明，不执行、不代表实际硬件写入',null,'Nouveau bios/init.c');if(op===0x71)break;e+=sz;}}});ptrs(['宏索引表','宏定义表','条件判断表','I/O 条件表','I/O 标志条件表','初始化函数表','私有启动脚本','数据数组表','PCIe 设置脚本','Devinit 表区'],2,2);field(22,2,'Devinit 表区长度（字节）');ptr(24,2,'启动脚本区');field(26,2,'启动脚本区长度（字节）');ptr(28,2,'NVLink 配置');ptr(30,2,'非 GC6 启动脚本区');field(32,2,'非 GC6 脚本区长度（字节）');}
 if(id==='L'&&v===1)ptr(0,2,'LVDS 信息表');
 if(id==='M'&&v===1){ptr(0,2,'显存复位脚本');field(2,1,'显存 Strap 配置数','不是显存颗粒数');ptrs(['Strap 映射表','VREF 开启脚本','DQS 开启脚本','DLCELL 开启脚本','DLCELL 关闭脚本'],2,3);}
 if(id==='M'&&v===2){field(0,1,'显存 Strap 配置数','不是通道数或颗粒数');ptr(1,2,'显存 Strap 映射表');ptr(3,2,'显存信息表','候选显存配置',memoryType);ptr(5,4,'M0205 候选配置表','官方规范标为保留；Nouveau 实现读取，按版本校验',t=>extra.nested(t,'M0205'),'Nouveau bios/M0205.c');ptr(9,4,'M0209 候选位域表','官方规范标为保留；Nouveau 实现读取，按版本校验',t=>extra.nested(t,'M0209'),'Nouveau bios/M0209.c');ptr(13,4,'显存分区信息表');ptr(17,4,'显存初始化脚本列表');}
 const emit2=(k,val,pp,sz,note='',tg=null,source=BIT_SOURCE)=>add('性能档位',prefix+k,val,pp,sz,note,tg,source);
 function vpstate(t){const src='NVIDIA vP-state 公开文档 / Nouveau vpstate.c';if(!inside(t,0x12)||b[t]!==0x10){emit2('虚拟 P-State 表 · 版本',inside(t,1)?hex(b[t],2):'不可读取',t,1,'公开规范只覆盖 0x10（GF11x–GM20x）；Pascal 及更新版本结构已变化，不做猜测',null,src);return;}
 const hl=b[t+1],esz=b[t+2],sl=b[t+3],sc=b[t+4],ec=b[t+5];if(hl<0x12||!inside(t,hl+ec*(esz+sl*sc))){warn('虚拟 P-State 表长度非法');return;}
 emit2('虚拟 P-State 表 · 表头',`版本 0x10 · ${ec} 个条目 · 每条含 ${sc} 个域频率`,t,hl,`表头 ${hl} B；基础记录 ${esz} B；域频率 ${sl} B`,null,src);
 [[0x0f,'基础频率档 (Base Clock) 条目号'],[0x10,'Boost 频率档条目号'],[0x11,'TDP 额定频率档条目号']].forEach(([x,k])=>emit2(k,b[t+x],t+x,1,'条目索引，对应下方 vP-State 条目',null,src));
 for(let j=0;j<ec&&j<64;j++){const q=t+hl+j*(esz+sl*sc);emit2(`vP-State 条目 ${j} · P-State 编号`,b[q],q,1,'该虚拟档位对应的 P-State',null,src);if(esz>=7)emit2(`vP-State 条目 ${j} · 频率`,`${u16(q+5)} MHz`,q+5,2,'Nouveau 取此处作为条目频率；对应哪个时钟域依 ROM 而定',null,src);}}
 
 const emitG=(G,k,val,pp,sz,note='',source=BIT_SOURCE,target=null)=>add(G,prefix+k,val,pp,sz,note,target,source);
 const NS='Nouveau bios/',rd=(e,x,l,w)=>x+w<=l?(w===1?b[e+x]:w===2?u16(e+x):u32(e+x)):null,mvs=n=>(n/1000).toFixed(1)+' mV';
 function perfTable(t,upper=limit(t)){const src=NS+'perf.c',G='性能档位',fits=(p,n)=>inside(p,n)&&p+n<=upper;if(!fits(t,6))return;const ver=b[t],hdr=b[t+1];let cnt,len,snr,ssz;
  if(ver===0x40){cnt=b[t+5];len=b[t+2];snr=b[t+4];ssz=b[t+3]}else if(ver>=0x20&&ver<0x40){cnt=b[t+2];len=b[t+3];snr=b[t+4];ssz=b[t+5]}else{emitG(G,'性能表 · 版本',`${hex(ver,2)}（公开代码未覆盖）`,t,6,'Nouveau 仅支持 0x20–0x3F 与 0x40；其余只保留原始字节，不做猜测',src);return}
  const stride=len+snr*ssz;if(hdr<6||!len||(snr&&!ssz)||!fits(t,hdr+cnt*stride)){warn('性能表长度非法');return}
  emitG(G,'性能表 · 表头',`版本 ${hex(ver,2)} · ${cnt} 个档位 · 每档 ${snr} 个子频率`,t,hdr,`表头 ${hdr} B；档位记录 ${len} B；子项 ${ssz} B`,src);
  for(let i=0;i<Math.min(cnt,64);i++){const e=t+hdr+i*stride,ps=b[e],L=`档位 ${i} · `;
   if(ps===0xff){emitG(G,L+'P-State','0xFF · 未使用',e,1,'Nouveau 会跳过该条目',src);continue}
   emitG(G,L+'P-State',`P${ps}`,e,1,'性能状态编号，数字越小性能越高',src);
   const f=(x,w,k,fmt,note)=>{const v=rd(e,x,len,w);if(v!==null)emitG(G,L+k,fmt?fmt(v):v,e+x,w,note||'',src)};const MHz=n=>`${n} MHz`;
   if(ver===0x40){if(len>=3){const field=emitG(G,L+'电压表索引','#'+b[e+2],e+2,1,'指向电压表中的条目号，不是电压值',src);ctx.registry?.link(field,'voltage-entry',b[e+2]);}f(0xb,1,'PCIe 速率',n=>({0:'5.0 GT/s (Gen2)',1:'2.5 GT/s (Gen1)',2:'8.0 GT/s (Gen3)',3:'2.5 GT/s (Gen1)'})[n&3],'Nouveau 取低 2 位；0 在代码中映射为 5.0 GT/s，请以代码为准');
    for(let j=0;j<Math.min(snr,16);j++){const q=e+len+j*ssz;if(ssz>=2&&inside(q,2))emitG(G,L+`子频率 ${j}`,`${u16(q)&0x3fff} MHz`,q,2,'低 14 位为频率；所属时钟域依 ROM 而定',src)}}
   else if(ver===0x30||ver===0x35){if(ver===0x30)f(2,2,'脚本指针',hex);f(6,1,'风扇转速');f(7,1,'电压表索引',n=>`#${n}`);f(8,2,'核心频率',MHz);f(0xa,2,'着色器频率',MHz);f(0xc,2,'显存频率',MHz);f(0x10,2,'视频解码频率',MHz);f(0x14,2,'显示频率',MHz)}
   else if([0x21,0x23,0x24].includes(ver)){
    // Nouveau perfEp: legacy core clock is shader clock plus signed MHz delta.
    f(4,1,'风扇转速');f(5,1,'电压表索引',n=>`#${n}`);f(6,2,'着色器频率',MHz);f(8,1,'核心频率偏移',n=>((n<<24)>>24)+' MHz');
    if(len>=9)emitG(G,L+'核心频率',MHz(u16(e+6)+((b[e+8]<<24)>>24)),e+6,3,'着色器频率加有符号偏移；Nouveau perfEp',src);
    f(0xb,2,'显存频率编码',n=>n,'Nouveau 按芯片组使用 1× 或 2× MHz；静态 ROM 不猜测倍率');
   }
   else if(ver===0x25){f(4,1,'风扇转速');f(5,1,'电压表索引',n=>`#${n}`);f(6,2,'核心频率',MHz);f(0xa,2,'着色器频率',MHz);f(0xc,2,'显存频率',MHz)}
   else emitG(G,L+'内容','未解码',e,Math.min(len,32),`版本 ${hex(ver,2)} 的档位记录，公开代码布局不同，保留原始字节`,src)}}
 function voltTable(t,upper=limit(t)){const src=NS+'volt.c',G='电压',fits=(p,n)=>inside(p,n)&&p+n<=upper;if(!fits(t,4))return;const ver=b[t];let hdr,cnt,len;
  if(ver===0x12){hdr=5;cnt=b[t+2];len=b[t+1]}else if(ver===0x20){hdr=b[t+1];cnt=b[t+2];len=b[t+3]}else if(ver===0x30||ver===0x40||ver===0x50){hdr=b[t+1];cnt=b[t+3];len=b[t+2]}else{emitG(G,'电压表 · 版本',`${hex(ver,2)}（公开代码未覆盖）`,t,8,'保留原始字节，不做猜测',src);return}
  if(hdr<4||(cnt&&len<((ver===0x50)?4:ver===0x40?1:2))||!fits(t,hdr+cnt*len)||((ver===0x40||ver===0x50)&&hdr<(ver===0x50?26:18))){warn('电压表长度非法');return}
  emitG(G,'电压表 · 表头',`版本 ${hex(ver,2)} · ${cnt} 档 · 每档 ${len} B`,t,hdr,`表头 ${hdr} B`,src);
  if(ver===0x40){const base=u32(t+4),step=(u16(t+8)<<16)>>16,mask=b[t+11],end=base+step*mask,max=u32(t+14)||Math.max(base,end),min=Math.min(base,end);
   emitG(G,'基准电压',mvs(base),t+4,4,'微伏为单位的原始值转换',src);emitG(G,'步进',step+' µV',t+8,2,'有符号 16 位',src);emitG(G,'VID 掩码',hex(mask,2),t+11,1,'电压 VID GPIO 位',src);emitG(G,'上限电压',mvs(max),t+14,4,'为 0 时 Nouveau 由基准+步进推算',src);
   for(let i=0;i<cnt;i++){const e=t+hdr+i*len;emitG(G,'电压原始记录 '+i,len+' B',e,len,'volt_entry_parse 对 0x40 无逐记录解释',src);}
   if(mask&&base&&step&&min>=0&&max<=0xffffffff&&min<=max)for(let i=0;i<=mask;i++){const uv=base+step*i;if(uv>=min&&uv<=max)emitG(G,'计算 VID '+i,mvs(uv),t+4,8,'基准 + VID × 有符号步进；不是原始记录；Nouveau volt/base.c',src);}
   return;
  }
  if(ver===0x50){const fl=u32(t+4);emitG(G,'控制方式',fl&1?'PWM':'GPIO VID',t+4,1,'偏移 4 的标志字节，bit0=PWM（Nouveau 注释为“似乎是标志”）',src);emitG(G,'最低电压',mvs(u32(t+0xa)),t+0xa,4,'',src);emitG(G,'最高电压',mvs(u32(t+0xe)),t+0xe,4,'',src);emitG(G,'基准电压',mvs(u32(t+0x12)&0xffffff),t+0x12,4,'低 24 位',src);
   if(fl&1){emitG(G,'PWM 频率',`${Math.round(u32(t+5)/1000)} Hz`,t+5,4,'',src);emitG(G,'PWM 范围',u32(t+0x16),t+0x16,4,'',src)}else{emitG(G,'VID 掩码',hex(b[t+6],2),t+6,1,'',src);emitG(G,'步进',`${u16(t+0x16)} µV`,t+0x16,2,'',src)}}
  ctx.registry?.register('voltage-entry',Array.from({length:cnt},(_,i)=>t+hdr+i*len));
  for(let i=0;i<cnt;i++){const e=t+hdr+i*len;let v=null,vid=null;
   if(ver===0x12||ver===0x20){v=b[e]*10000;vid=b[e+1]}else if(ver===0x30){v=b[e]*10000;vid=b[e+1]>>2}else if(ver===0x50){const x=u32(e);v=x&0x1fffff;vid=(x>>>23)&255}
   if(v!==null)emitG(G,`电压档 ${i}`,mvs(v),e,len,`VID 编码 ${hex(vid,2)}；性能表里的“电压表索引”指向这里`,src)}}
 function vmapTable(t){const src=NS+'vmap.c',G='电压';if(!inside(t,4))return;const ver=b[t],hdr=b[t+1],len=b[t+2],cnt=b[t+3];if(ver!==0x10&&ver!==0x20){emitG(G,'电压映射表 · 版本',`${hex(ver,2)}（公开代码未覆盖）`,t,4,'保留原始字节',src);return}
  if(!len||!inside(t,hdr+cnt*len)){warn('电压映射表长度非法');return}emitG(G,'电压映射表 · 表头',`版本 ${hex(ver,2)} · ${cnt} 条 · 每条 ${len} B`,t,hdr,'',src);
  for(let i=0;i<cnt;i++){const e=t+hdr+i*len;if(ver===0x20&&len>=0x0a){emitG(G,`映射 ${i} · 模式 / 链接`,`${hex(b[e],2)} / ${hex(b[e+1],2)}`,e,2,'',src);emitG(G,`映射 ${i} · 最小 / 最大`,`${u32(e+2)} / ${u32(e+6)}`,e+2,8,'Nouveau 未标注单位，保留原值',src)}else if(ver===0x10&&len>=8)emitG(G,`映射 ${i} · 最小 / 最大`,`${u32(e)} / ${u32(e+4)}`,e,8,'Nouveau 未标注单位，保留原值',src)}}
 function thermTable(t,upper=limit(t)){const src=NS+'therm.c',G='温控 / 风扇',fits=(p,n)=>inside(p,n)&&p+n<=upper;if(!fits(t,4))return;const ver=b[t],hdr=b[t+1],len=b[t+2],cnt=b[t+3];if(hdr<4||(cnt&&!len)||!fits(t,hdr+cnt*len)){warn('温控表长度非法');return}
  // The upstream generic parser does not establish semantics for every version.
  // Conservatively decode only the legacy 0x10 / 3-byte geometry.
  if(ver!==0x10||len!==3){warn('温控表：未确认版本或记录布局，保留原始数据');emitG(G,'温控表 · 未支持布局',`${hex(ver,2)} · ${cnt} 条 · ${len} B`,t,hdr,'不将未知布局解释为温度阈值',src);for(let i=0;i<cnt;i++)emitG(G,`温控原始记录 ${i}`,len+' B',t+hdr+i*len,len,'未确认布局',src);return;}
  emitG(G,'温控表 · 表头',`版本 ${hex(b[t],2)} · ${cnt} 条`,t,hdr,`表头 ${hdr} B；每条 ${len} B：1 字节类型 + 16 位值`,src);
  const th=v=>`${(v&0xff0)>>4} °C（回差 ${v&0xf} °C）`,duty=[0,0,25,0,40,0,50,0,75,0,85,0,100,0,100,0];let sec=0;
  const names={0x00:['阈值分区',v=>{sec=v;return `分区 ${v}`}],0x01:['传感器分区开始',()=>'—'],0x04:['临界温度 Critical',th],0x07:['降频温度 Down-clock',th],0x08:['风扇加速温度 Fan boost',th],0x32:['关机温度 Shutdown',th],0x10:['传感器偏移 分子',v=>v],0x11:['传感器偏移 分母',v=>v],0x12:['传感器斜率 乘数',v=>v],0x13:['传感器斜率 除数',v=>v],0x22:['风扇占空比范围',v=>`${v&0xff}% – ${(v&0xff00)>>8}%`],0x24:['风扇档位触发',v=>`${th(v)} → 占空比 ${duty[(v&0xf000)>>12]}%`],0x25:['风扇档位占空比',v=>`${v}%`],0x26:['风扇 PWM 频率',v=>v],0x3b:['风扇 bump 周期',v=>v],0x3c:['风扇 slow-down 周期',v=>v]};
  for(let i=0;i<Math.min(cnt,128);i++){const e=t+hdr+i*len,ty=b[e],v=u16(e+1),L=`条目 ${i} · `;
   if(ty===0x46){emitG(G,L+'线性风扇温度范围',`${b[e+1]} – ${b[e+2]} °C`,e,3,'',src);continue}
   const n=names[ty];if(n){const out=n[1](v);emitG(G,L+n[0],out,e,3,ty===0x04||ty===0x07||ty===0x08||ty===0x32?`类型 ${hex(ty,2)}；Nouveau 仅采用分区 0 的阈值（当前分区 ${sec}）`:`类型 ${hex(ty,2)}`,src)}else emitG(G,L+`类型 ${hex(ty,2)}`,hex(v,4),e,Math.min(len,8),'公开代码未解释该类型，保留原值',src)}}
 function fanTable(t){const src=NS+'fan.c',G='温控 / 风扇';if(!inside(t,4))return;const ver=b[t],hdr=b[t+1],len=b[t+2],cnt=b[t+3];if(ver!==0x10){emitG(G,'风扇表 · 版本',`${hex(ver,2)}（公开代码未覆盖）`,t,4,'',src);return}
  if(len<0x0f||!inside(t,hdr+cnt*len)){warn('风扇表长度非法');return}emitG(G,'风扇表 · 表头',`版本 0x10 · ${cnt} 条`,t,hdr,'',src);
  for(let i=0;i<Math.min(cnt,8);i++){const e=t+hdr+i*len,ty=b[e];emitG(G,`风扇 ${i} · 控制类型`,({0:'开关式 Toggle',1:'PWM',2:'PWM（变体）'})[ty]||`未知 ${ty}`,e,1,'Nouveau 注释：1 与 2 的区别尚不明确',src);emitG(G,`风扇 ${i} · 占空比范围`,`${b[e+2]}% – ${b[e+3]}%`,e+2,2,'',src);emitG(G,`风扇 ${i} · PWM 频率`,u32(e+0xb)&0xffffff,e+0xb,4,'低 24 位，单位依 ROM',src)}}
 function powerTable(t){const src=NS+'power_budget.c',G='功耗预算';if(!inside(t,4))return;const ver=b[t],hdr=b[t+1],len=b[t+2],cnt=b[t+3];if(ver!==0x20&&ver!==0x30){emitG(G,'功耗预算表 · 版本',`${hex(ver,2)}（公开代码未覆盖）`,t,4,'',src);return}
  if(len<0x0e||!inside(t,hdr+cnt*len)){warn('功耗预算表长度非法');return}const cap=b[t+(ver===0x20?9:0xa)];emitG(G,'功耗预算表 · 表头',`版本 ${hex(ver,2)} · ${cnt} 条`,t,hdr,`表头 ${hdr} B；功耗上限条目 #${cap===0xff?'无':cap}`,src);
  const w=n=>`${n}（若单位为 mW ≈ ${(n/1000).toFixed(1)} W）`;for(let i=0;i<Math.min(cnt,16);i++){const e=t+hdr+i*len;emitG(G,`预算 ${i} · 最小`,w(u32(e+2)),e+2,4,'Nouveau 字段名 min_w，单位未标注',src);emitG(G,`预算 ${i} · 平均`,w(u32(e+6)),e+6,4,'avg_w',src);emitG(G,`预算 ${i} · 最大`,w(u32(e+0xa)),e+0xa,4,'max_w'+(i===cap?'；此条为功耗上限条目':''),src)}}
 function boostTable(t){const src=NS+'boost.c',G='性能档位';if(!inside(t,6))return;const ver=b[t];if(ver!==0x11){emitG(G,'Boost 表 · 版本',`${hex(ver,2)}（公开代码未覆盖）`,t,6,'',src);return}
  const hdr=b[t+1],cnt=b[t+5],len=b[t+2],snr=b[t+4],ssz=b[t+3],stride=len+snr*ssz;if(!len||!inside(t,hdr+cnt*stride)){warn('Boost 表长度非法');return}emitG(G,'Boost 表 · 表头',`版本 0x11 · ${cnt} 条`,t,hdr,'',src);
  for(let i=0;i<Math.min(cnt,32);i++){const e=t+hdr+i*stride;emitG(G,`Boost ${i} · 所属 P-State`,`P${(u16(e)&0x1e0)>>5}`,e,2,'',src);emitG(G,`Boost ${i} · 频率范围`,`${u16(e+2)} – ${u16(e+4)} MHz`,e+2,4,'',src);
   for(let j=0;j<Math.min(snr,8);j++){const q=e+len+j*ssz;if(inside(q,6))emitG(G,`Boost ${i} · 子项 ${j}`,`域 ${b[q]} · ${b[q+1]}% · ${u16(q+2)}–${u16(q+4)} MHz`,q,6,'域编号含义依 ROM',src)}}}
 function cstepTable(t){const src=NS+'cstep.c',G='性能档位';if(!inside(t,6))return;const ver=b[t];if(ver!==0x10){emitG(G,'时钟步进表 · 版本',`${hex(ver,2)}（公开代码未覆盖）`,t,6,'',src);return}
  const hdr=b[t+1],cnt=b[t+3],len=b[t+2],xnr=b[t+5],xsz=b[t+4];if(!len||!xsz||!inside(t,hdr+cnt*len+xnr*xsz)){warn('时钟步进表长度非法');return}emitG(G,'时钟步进表 · 表头',`版本 0x10 · ${cnt} 条 · ${xnr} 个步进`,t,hdr,'',src);
  for(let i=0;i<Math.min(cnt,32);i++){const e=t+hdr+i*len;emitG(G,`步进条目 ${i} · P-State / 步进索引`,`P${(u16(e)&0x1e0)>>5} / #${b[e+3]}`,e,4,'',src)}
  for(let i=0;i<Math.min(xnr,64);i++){const e=t+hdr+cnt*len+i*xsz;emitG(G,`步进 ${i} · 频率 / 电压索引`,`${u16(e)} MHz / #${b[e+4]}`,e,xsz,'电压索引指向电压表',src)}}
 function falconDir(t){const src=NS+'pmu.c',G='Falcon 微码';if(!inside(t,4))return;const hdr=b[t+1],len=b[t+2],cnt=b[t+3];if(hdr<4||len<6||!inside(t,hdr+cnt*len)){warn('Falcon 微码目录长度非法');return}
  emitG(G,'目录 · 表头',`${cnt} 个条目`,t,hdr,`表头 ${hdr} B；每条 ${len} B；Nouveau 注释首字节“可能是版本”：${hex(b[t],2)}`,src);
  for(let i=0;i<Math.min(cnt,32);i++){const e=t+hdr+i*len,ty=b[e],d=u32(e+2),a=resolve(d),L=`条目 ${i} · `;emitG(G,L+'应用 ID',({4:'DEVINIT · 设备初始化',0x85:'FWSEC_PROD（新架构文档）'})[ty]||'未知应用 '+hex(ty,2),e,1,'应用 ID 不是 MMIO 引擎编号',src);emitG(G,L+'目标处理器 ID',b[e+1]===1?'PMU (0x01)':hex(b[e+1],2),e+1,1,'其他处理器编码暂未验证',src);
   if(!d||!ok(a,1)){emitG(G,L+'描述符',d?`无效 ${hex(d,8)}`:'NULL',e+2,4,d?'指向文件外':'未配置',src);continue}
   emitG(G,L+'描述符位置',hex(a,6),e+2,4,'微码描述符候选位置；布局须另行验证',src,a);
   if(ty!==4||b[e+1]!==1||!inside(a,0x30)){emitG(G,L+'描述符解析状态','未展开',a,4,'仅对 DEVINIT / PMU 使用旧版描述符候选布局；不套用现代 FWSEC 描述符',src);continue;}const ia=u32(a+8),aa=u32(a+0xc),bp=u32(a+0x10),b0=u32(a+0x18),b1=u32(a+0x1c),cs=u32(a+0x20),dof=u32(a+0x24),da=u32(a+0x28),ds=u32(a+0x2c),bs=b1-b0,note='布局取自 Nouveau 对 PMU 微码的读取代码；其他类型是否同布局未验证';
   emitG(G,L+'入口地址 (falcon)',hex(ia,8),a+8,4,note,src);emitG(G,L+'参数地址 (falcon)',hex(aa,8),a+0xc,4,note,src);emitG(G,L+'引导加载地址 (falcon)',hex(bp+b0,8),a+0x10,4,'= 偏移 0x10 与 0x18 之和',src);
   if(bs>=0&&ok(a+0x30,bs+cs)&&ok(a+0x30+dof,ds)){const bf=a+0x30,cf=bf+bs,df=a+0x30+dof;emitG(G,L+'引导段 (文件内)',`${bs} 字节`,bf,Math.max(1,Math.min(bs,32)),'位于描述符 +0x30',src,ok(bf)?bf:null);emitG(G,L+'代码段 (文件内)',`${cs} 字节`,cf,Math.max(1,Math.min(cs,32)),'紧随引导段',src,ok(cf)?cf:null);emitG(G,L+'数据段 (文件内)',`${ds} 字节 → falcon 地址 ${hex(da,8)}`,df,Math.max(1,Math.min(ds,32)),'偏移来自描述符 +0x24',src,ok(df)?df:null)}else emitG(G,L+'段大小',`引导 ${bs} / 代码 ${cs} / 数据 ${ds}`,a+0x18,0x18,'数值不合理，布局可能不同，保留原值',src)}}
  if(id==='P'&&v===2){
   const dec={0:t=>perfTable(t,bounded(t)),4:t=>{if(b[t]===0x11){if(!decodeMemoryClock(ctx,t,bounded(t))){warn('显存频率表 0x11：表头或记录长度不支持；未使用旧 rammap 解码');emit('显存频率表 · 未支持布局',hex(b[t],2),t,1,'保留原始字节，不回退旧版本');}}else extra.nested(t,'rammap');},8:t=>extra.nested(t,'timing'),12:t=>voltTable(t,bounded(t)),16:t=>thermTable(t,bounded(t)),32:vmapTable,40:t=>extra.icc(t,bounded(t)),44:powerTable,48:boostTable,52:cstepTable,56:vpstate,88:fanTable};
   const legacy={12:'电压表',32:'电压映射表',44:'功耗预算',48:'Boost 表',52:'时钟步进表',88:'风扇表'};
   // Bound each new decoder by the next distinct directory pointer; preserve original pointers.
   const targets=[];for(let x=0;x+4<=len&&x<perfNames.length*4;x+=4){const a=u32(o+x);const t=resolve(a);if(a&&inside(t))targets.push(t);}
   const sorted=[...new Set(targets)].sort((a,b)=>a-b);
   const bounded=t=>Math.min(limit(t),sorted.find(p=>p>t)??b.length);
   const extraSlots=new Set([0x00,0x14,0x18,0x20,0x28,0x2c,0x38,0x3c,0x40,0x44,0x48,0x4c,0x50,0x54,0x5c,0x60,0x64,0x68,0x6c,0x70,0x74,0x78,0x7c,0x80,0x84,0x88,0x8c,0x90,0x94,0x98]);
   for(let j=0;j<perfNames.length&&has(j*4,4);j++){const x=j*4,fn=dec[x],name=perfNames[j],ext=extraSlots.has(x);
    ptr(x,4,name,ext?'按版本解析表头、记录及已确认字段':legacy[x]?`官方目录名；Nouveau 在该偏移采用 ${legacy[x]} 布局，只有版本匹配才展开`:fn?'按子表版本展开':'官方目录已识别，子表格式暂未覆盖',t=>{
      const specialized=x===0x00&&b[t]===0x50||x===0x20&&b[t]===0x30||x===0x38&&b[t]===0x20||x===0x2c&&b[t]===0x30&&b[t+1]>=36&&b[t+2]>=46||x===0x28&&b[t]===0x20&&b[t+1]>=8&&b[t+2]>=21;
      // Do not run an older decoder against a recognized modern layout.
      if(ext&&(!fn||specialized)){decodePowerSubtable(ctx,x,t,name,bounded(t));return;}
      if(fn){fn(t,name);if(x===0x04||x===0x08){const end=bounded(t);if(end>t)add('显存配置',prefix+name+' · 完整表范围',end-t+' B',t,end-t,'相邻表指针给出的上界；可通过十六进制查看完整数据',null,'BIT P directory');}}
    },BIT_SOURCE);
   }
  }
  if(id==='P'&&v===1){ptr(0,4,'性能表','旧版',t=>perfTable(t));ptr(4,4,'显存时序表','旧版',t=>extra.nested(t,'timing'));}
 if(id==='S'&&[1,2].includes(v)){
  const names=v===2?['启动消息','版本字符串','版权信息','OEM 字符串','板卡厂商名称','板卡产品名称','板卡版本']:['启动消息','OEM 字符串','板卡厂商名称','板卡产品名称','板卡版本'];
  names.forEach((k,j)=>{const x=j*3,t=ptr(x,2,k+'指针'),m=field(x+2,1,k+'最大长度','固件声明的长度上限（字节），不是实际文本长度');
   if(t===null||m===null)return;
   if(!inside(t,1)){warn(k+'：字符串指针不在 Legacy ROM 范围内');return;}
   // Read within the declared bound, permitting a NUL at the boundary.
   let e=t;while(e-t<m&&inside(e,1)&&b[e]!==0)e++;
   const terminated=inside(e,1)&&b[e]===0;
   const d=decodeRomText(b.subarray(t,e));
   const note=`实际长度 ${e-t} B（不含 NUL）；${d.encoding}；${terminated?'NUL 结尾':'长度范围内未发现 NUL'}${d.lineCount?'；换行符已规范化显示，原始字节保留':''}`;
   emit(k,d.text||'（空字符串）',t,e-t+(terminated?1:0),note);
  });
 }
 if(id==='T'&&v===1)ptr(0,2,'TMDS 信息表');
 if(id==='U'&&v===1){ptr(0,2,'显示初始化脚本表');field(2,1,'显示控制标志');['白色过扫描诊断边框','无显示子系统 NO_DISPLAY_SUBSYSTEM','FPGA 显示子系统','运行驱动时避免操作显存池','双显示头像素时钟偏移','启动时禁止 DP 热插拔','允许读取 DPCD 检测 DP 设备'].forEach((k,j)=>flag(2,j,k,'固件标志，不等同硬件检测'));ptr(3,2,'SLI 表头');}
 if(id==='V'&&v===1){ptr(0,2,'虚拟 Strap 字段表');field(2,2,'虚拟 Strap 字段寄存器编码','原始编码，不直接视为完整 MMIO 地址');ptr(4,2,'虚拟 Strap 映射表');}
 if(id==='d'&&v===1)ptr(0,2,'DisplayPort 信息表');
 if(id==='p'&&v===1){ptr(0,2,'PMU 旧版函数表');ptr(2,4,'PMU 函数表（32 位）');ptr(6,4,'PMU IFR 指令镜像');field(10,4,'指令镜像大小','字节');field(14,1,'应用 ID');ptr(15,4,'镜像信息');ptr(19,4,'PMU IFR 数据镜像');field(23,4,'数据镜像大小','字节');}
  if(id==='p'&&v===2)ptr(0,4,'Falcon 微码目录','仅定位与解析目录，不执行或修改微码',falconDir,NS+'pmu.c');
 if(id==='u'&&v===1){field(0,4,'最低 UEFI 驱动版本（原始值）');field(4,1,'UEFI 兼容等级');field(5,8,'UEFI 标志原始值');flag(5,0,'UEFI 禁用显示切换');flag(5,1,'UEFI 启用 LCD 诊断');flag(5,2,'UEFI 无闪烁模式禁用');}
 if(id==='x'&&v===1){field(0,1,'MXM 模块规范版本（BCD）');field(1,1,'MXM 模块标志', '',n=>`${hex(n,2)} · ${({0:'非 MXM',1:'Type I',2:'Type II',3:'Type III',4:'Type IV',15:'未定义'})[n&15]||'保留'}`);field(2,1,'MXM 配置标志');flag(2,0,'要求 MXM 结构');flag(2,1,'MXM 结构校验失败');field(3,1,'DP 驱动强度缩放');ptr(4,2,'MXM 数字接口映射表');ptr(6,2,'MXM DDC/AUX 映射表');}
 if(id==='i'&&[1,2].includes(v)){const src='Nouveau 公开驱动观察（旧版结构，Pascal 未独立验证）';field(0,4,'候选 BIOS 版本字','旧驱动观察；保留原值',null,src);field(5,1,'候选 BIOS 功能字节','旧驱动观察；不推断具体功能',null,src);}
 // Every byte not covered by a schema remains inspectable, without guessing pointer types.
 for(let i=0;i<len;){if(i>=4096){emit("剩余原始区",`${len-i} 字节`,o+i,len-i,"大块未知数据；点击偏移查看",null,"原始 ROM");break;}if(used[i]){i++;continue;}let j=i+1;while(j<len&&!used[j]&&j-i<16)j++;emit(`未解码区 +${hex(i,2)}`,raw(o+i,j-i),o+i,j-i,'公开结构未覆盖；只显示原始字节',null,'原始 ROM');i=j;}
}


export {decodeToken,decodeBoardTables,decodeRomText};
