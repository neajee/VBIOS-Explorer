import {readModernVfe} from './modern-vfe-r6.js';
import {readFactoryClocks,readThermalPolicies,readThermalMonitor} from './static-power-visuals.js';
// Read-only BIT P subtable schemas. Each field is an independent interpretation
// of public NVIDIA nvgpu definitions or envytools nvbios/power.c. No cross-version guesses.
import {hex} from './format.js';
import {vfeVariableSchema,vfeEquationSchema,sensorFields,policyFields,topologyFields,policyLimit} from './private-fields.js';
const E='envytools nvbios/power.c',N='NVIDIA nvgpu/include/nvgpu/bios.h';
const index=v=>v===255?'0xFF (N/A)':'#'+v;
const uv=v=>v+' µV ('+(v/1000).toFixed(3)+' mV)';
const temp=v=>(v/32).toFixed(2)+' °C';
const signedTemp=v=>temp((v<<16)>>16);
const raw=v=>hex(v,8);
const bool=v=>v?'Enabled (1)':'Disabled (0)';
const enumv=(names,v)=>names[v]?names[v]+' ('+hex(v,2)+')':hex(v,2);
const f=(offset,width,key,format=v=>v)=>({offset,width,key,format});
const b=(o,k,fmt)=>f(o,1,k,fmt),w=(o,k,fmt)=>f(o,2,k,fmt),d=(o,k,fmt)=>f(o,4,k,fmt);
const idx=(o,k,ref)=>({...b(o,k,index),ref});
const mask=(o,k,bit)=>d(o,k,v=>bool((v>>>bit)&1));
// Fixed-record headers as independently confirmed by envytools. A known header
// does not imply that the payload semantics are known.
const fixed=new Map([
 [0x14,[0x10]],[0x18,[0x10]],[0x3c,[0x10,0x20]],[0x40,[0x10]],
 [0x48,[0x10]],[0x4c,[0x10]],[0x50,[0x10]],[0x54,[0x10]],
 [0x5c,[0x10]],[0x60,[0x10,0x20]],[0x64,[0x10]],
 [0x68,[0x10]],[0x6c,[0x10]],[0x70,[0x10]],[0x74,[0x10]],
 [0x78,[0x10]],[0x7c,[0x10]],[0x80,[0x10]],[0x84,[0x10]],
 [0x88,[0x10]],[0x8c,[0x10]],[0x90,[0x10,0x20]],[0x94,[0x10]],[0x98,[0x10]]
]);
const typeRail={0:'Invalid',1:'Single rail',2:'Split rail multi-step',3:'Split rail single-step',4:'Single rail multi-step'};
const thermClass={0:'Invalid',1:'GPU',2:'GPU GPC TSOSC',3:'GPU GPC SCI',112:'HBM2 site',113:'HBM2 combined'};
export function decodePowerSubtable(ctx,slot,t,name,limit){
 const {b:bytes,u16,u32,ok,add,registry}=ctx,g='性能 / 功耗',P='P v2 · '+name+' · ';
 const within=(p,n=1)=>ok(p,n)&&p>=t&&p+n<=limit;
 const put=(k,v,p,s,n='',src=E)=>add(g,P+k,v,p,s,n,null,src);
 const read=(p,s)=>s===1?bytes[p]:s===2?u16(p):s===3?u16(p)+bytes[p+2]*65536:u32(p);
 const slice=(p,s)=>Array.from(bytes.subarray(p,p+Math.min(s,32)),v=>v.toString(16).padStart(2,'0').toUpperCase()).join(' ')+(s>32?' …':'');
 const field=(p,n,L,schema,src)=>{for(const x of schema)if(x.offset+x.width<=n){const raw=read(p+x.offset,x.width),f=put(L+x.key,x.format(raw),p+x.offset,x.width,'',src);if(x.ref)registry?.link(f,x.ref,raw);}};
 const metadata=(h,r,c)=>{put('Table version',hex(bytes[t],2),t,1);put('Header size',h+' B',t+1,1);put('Record size',r+' B',t+2,1);put('Record count',c,t+3,1);};
 const record=(p,r,L,schema=[],src=E)=>{put(L+'Record',r+' B',p,r,'完整记录可展开查看；未知字段不赋予物理含义',src);field(p,r,L,schema,src);
  const covered=new Uint8Array(r);for(const x of schema)if(x.offset+x.width<=r)covered.fill(1,x.offset,x.offset+x.width);
  for(let i=0;i<r;){if(covered[i]){i++;continue;}let width=1;while(width<4&&i+width<r&&!covered[i+width])width++;if(width===3)width=2;
   put(L+'Unknown +'+hex(i,2),hex(width===1?bytes[p+i]:width===2?u16(p+i):u32(p+i),width*2),p+i,width,'未确认字段含义；原始整数',src);i+=width;}
 };
 const reject=()=>{if(within(t))put('Table version',hex(bytes[t],2),t,1,'未支持的版本或布局；仅保留原始字节');return false;};
 if(!within(t,2))return reject();
 const v=bytes[t],h=bytes[t+1];
 // Observed Pascal 0x50 record structure; frequency interpretation is provisional.
 if(slot===0&&v===0x50){
  if(!within(t,6))return reject();const r=bytes[t+2],c=bytes[t+3],s=bytes[t+4],n=bytes[t+5],stride=r+s*n;
  if(h<10||r!==3||s!==6||!c||!n||!within(t,h+c*stride))return reject();
  metadata(h,r,c);put('Clock record size',s+' B',t+4,1);put('Clock record count',n,t+5,1);
  put('Header record',h+' B',t,h,'Pascal 0x50 布局经样本交叉核对；字段语义部分待确认','GP104 sample layout / nvgpu 0x60 reference');
  for(let i=0;i<c;i++){const p=t+h+i*stride,L='Entry '+i+' · ';record(p,r,L,[b(0,'P-State candidate',v=>v===255?'Disabled (0xFF)':'Level '+v),b(1,'Flags',v=>hex(v,2)),b(2,'Parameter code')],'GP104 sample layout');if(bytes[p]===255)continue;for(let j=0;j<n;j++){const q=p+r+j*s;const isCode=n===9&&j===8;const render=v=>String(v)+(isCode?'（编码，单位未确认）':' MHz（候选）');record(q,s,L+'Clock '+j+' · ',[w(0,isCode?'Nominal code':'Nominal frequency candidate',v=>render(v&0x3fff)),d(2,'Clock parameter',raw),d(2,isCode?'Minimum code':'Minimum frequency candidate',v=>render(v&0x3fff)),d(2,isCode?'Maximum code':'Maximum frequency candidate',v=>render((v>>>14)&0x3fff))],'GP104 sample layout / nvgpu 0x60 reference');}}return true;
 }
 // Header-only PERF TEST SPEC, confirmed by envytools; no fabricated record count.
 if(slot===0x44){if(v!==0x10||h<2||!within(t,h))return reject();put('Table version',hex(v,2),t,1);put('Header size',h+' B',t+1,1);put('Header record',h+' B',t,h,'完整记录可展开查看；未知字段不赋予物理含义');return true;}
 // vP-state v0x20 uses a different subentry order than v0x10.
 if(slot===0x38&&v===0x20){
  if(!within(t,6))return reject();const r=bytes[t+2],c=bytes[t+3],n=bytes[t+4],s=bytes[t+5],stride=r+n*s;
  if(h<16||r<1||(n&&s<4)||!within(t,h+c*stride))return reject();metadata(h,r,c);
  registry?.register('vpstate',Array.from({length:c},(_,i)=>t+h+i*stride));field(t,h,'Header · ',[idx(6,'Boost index','vpstate'),idx(7,'Turbo boost index','vpstate'),idx(8,'Rated TDP index','vpstate'),idx(12,'VRHOT index','vpstate'),idx(13,'Battery limit index','vpstate')],E);
  for(let i=0;i<c;i++){const p=t+h+i*stride,L='Entry '+i+' · ';record(p,r,L,[b(0,'P-State',v=>v===255?'0xFF (N/A)':'P'+v)]);for(let j=0;j<n;j++){const q=p+r+j*s;put(L+'Clock '+j+' · Domain slot index',j,q,0,'子记录序号，不是已确认的物理域 ID');record(q,s,L+'Clock '+j+' · ',[w(2,'Frequency encoding',v=>hex(v,4))]);}}return true;
 }
 // Continuous V/F equations v0x30 has two distinct arrays, not fixed records.
 if(slot===0x20&&v===0x30){
  // Modern 25-byte equations have 16-bit indices and a distinct header.
  // Register only independently recognized geometry; corpus decoder owns these rows.
  const modern=readModernVfe(bytes,t,limit);
  if(modern){registry?.register('vfe-variable',modern.variables.map(v=>v.type?v.offset:null));registry?.register('vfe-equation',modern.equations.map(e=>e.type?e.offset:null));put('Table version',hex(v,2),t,1,'现代 VFE；由专用解码器展开',N);put('完整表范围',modern.h+modern.vr*modern.vc+modern.er*modern.ec+' B',t,modern.h+modern.vr*modern.vc+modern.er*modern.ec,'现代 VFE 声明范围',N);return true;}
  if(!within(t,7))return reject();const vr=bytes[t+2],vc=bytes[t+3],er=bytes[t+4],ec=bytes[t+5];
  if(h<7||vr!==25||er!==24||!within(t,h+vr*vc+er*ec))return reject();
  put('Table version',hex(v,2),t,1,'',N);field(t,h,'Header · ',[b(1,'Header size'),b(2,'Variable size'),b(3,'Variable count'),b(4,'Equation size'),b(5,'Equation count'),b(6,'Polling period',v=>v+' ms')],N);
  registry?.register('vfe-variable',Array.from({length:vc},(_,i)=>bytes[t+h+i*vr]?t+h+i*vr:null));registry?.register('vfe-equation',Array.from({length:ec},(_,i)=>bytes[t+h+vc*vr+i*er]?t+h+vc*vr+i*er:null));
  for(let i=0;i<vc;i++){const p=t+h+i*vr,L='Variable '+i+' · ';record(p,vr,L,vfeVariableSchema(bytes[p],vc),N);}
  for(let i=0;i<ec;i++){const p=t+h+vc*vr+i*er,L='Equation '+i+' · ',vi=bytes[p+1],inputType=vi<vc?bytes[t+h+vi*vr]:-1;record(p,er,L,vfeEquationSchema(bytes[p],bytes[p+23]&15,vc,ec,inputType),N);}return true;
 }
 // P+0x98 is two arrays, not a conventional single fixed-record table.
 if(slot===0x98){
  const model=readFactoryClocks(bytes,t,limit);
  if(!model)return reject();
  const src='VIX reviewed factory clock record (Turing–Blackwell)';
  metadata(model.h,5,2);put('Array B record size','5 B',t+4,1,'',src);put('Array B record count',2,t+5,1,'',src);
  if(model.clockFlag!==null)put('Header clock flag',model.clockFlag,t+6,1,'Physical meaning not established',src);
  put('Layout status',model.reviewed?'Reviewed geometry':'Invalid entry flag',t,model.h,'Unknown flags invalidate the interpreted record; domain mapping on older GPUs is unverified',src);
  for(const x of model.rows){const L='Array '+x.id+' · ';put(L+'Flag',x.flag===1?'Enabled (1)':x.flag===0?'Disabled (0)':hex(x.flag,2),x.offset,1,'',src);
   put(L+'Frequency encoding',x.khz+' kHz',x.offset+1,4,'Array A signed; array B unsigned; disabled values remain raw stored data',src);
   if(model.reviewed&&x.flag===1)put(L+'Frequency',x.mhz+' MHz',x.offset+1,4,x.id==='A0'?'GPC offset on reviewed modern HAL':x.id==='A1'?'Memory offset on reviewed modern HAL':x.id==='B1'?'Rated boost on reviewed modern HAL':'Physical clock role not confirmed',src);
  }return true;
 }
 // Thermal Monitor only has a publicly established header/record geometry.
 if(slot===0x94){
  const model=readThermalMonitor(bytes,t,limit);if(!model)return reject();
  metadata(model.h,model.r,model.c);
  put('Interpretation status','Structure only',t,model.h,'No published field units or thermal thresholds; do not infer Celsius',E);
  if(model.h>4)put('Header record',model.h+' B',t,model.h,'Raw header',E);
  for(let i=0;i<model.c;i++)record(t+model.h+i*model.r,model.r,'Entry '+i+' · ',[],E);
  return true;
 }
 // Modern thermal policies have reviewed geometries and signed 1/32 °C triplets.
 if(slot===0x50){
  const model=readThermalPolicies(bytes,t,limit);
  if(model){const src='VIX reviewed thermal policy record (Turing–Blackwell)';metadata(model.h,model.r,model.c);
   if(model.version===0x10)put('Header · Maximum operating temperature index',index(bytes[t+9]),t+9,1,'Only interpreted for matching 0x10 layout',src);
   for(const row of model.rows){const L='Entry '+row.index+' · ';const schema=[b(0,'Policy class'),b(1,'Channel code')];if(row.policyClass>=1&&row.policyClass<=5)for(let j=0;j<3;j++)schema.push(w(2+j*2,'Temperature T'+j,signedTemp));record(row.offset,model.r,L,schema,src);}
   return true;
  }
 }
 if(!within(t,4))return reject();const r=bytes[t+2],c=bytes[t+3];
 const modernPolicy=slot===0x2c&&v===0x30&&h>=36&&r>=46;
 const sensor=slot===0x28&&v===0x20&&h>=8&&r>=21;
 if(!(fixed.get(slot)?.includes(v)||modernPolicy||sensor)||h<4||(c&&r<1)||!within(t,h+c*r))return reject();
 metadata(h,r,c);
 let schema=[],hs=[],src=E;
 switch(slot){
 case 0x14: if(r>=3){schema=[b(0,'Sensor class',v=>enumv(thermClass,v)),idx(1,'I²C device index'),b(2,'Flags',v=>hex(v,2))];src=N;}break;
 case 0x18: if(r>=16)schema=[b(0,'Enable code'),b(1,'Mode'),w(8,'PWM frequency code'),w(10,'Maximum duty code'),w(12,'Duty offset',v=>(v<<16)>>16)];break;
 case 0x28: if(sensor){src=N;hs=[d(4,'Board adjustment script pointer',raw)];schema=[];}break;
 case 0x2c: if(modernPolicy){src=N;hs=[w(4,'Base sample period'),w(6,'Minimum client sample period'),b(8,'Relation record size'),b(9,'Relation count'),idx(10,'TGP policy index','power-policy'),idx(11,'RTP policy index','power-policy'),idx(12,'MXM policy index','power-policy'),idx(13,'D-notifier policy index','power-policy'),d(14,'D2 limit'),d(18,'D3 limit'),d(22,'D4 limit'),d(26,'D5 limit'),b(30,'Low sampling multiplier'),idx(31,'Power target policy index','power-policy'),idx(32,'Power target floor index','power-policy'),idx(33,'SMBus policy index','power-policy'),b(34,'Violation record size'),b(35,'Violation count')];schema=[idx(1,'Channel index','power-channel'),b(35,'Past length'),b(36,'Next length'),w(37,'Minimum ratio code'),w(39,'Maximum ratio code'),b(41,'Sample multiplier'),d(42,'Filter parameter',raw)];}break;
 case 0x3c: if(v===0x20&&r>=22&&h>=6){src=N;hs=[b(4,'Relation record size'),b(5,'Relation count')];schema=[b(1,'Power rail ID',v=>hex(v,2))];}break;
 case 0x48: if(r>=5&&h>=9){src=N;hs=['GPU average','GPU maximum','Board','Memory','Power supply'].map((k,i)=>idx(4+i,k+' channel index'));schema=[b(0,'Class',v=>enumv({1:'Device'},v)),idx(1,'Sensor device index'),idx(2,'Provider index'),b(3,'Parameter 2'),b(4,'Flags',v=>hex(v,2))];}break;
 case 0x50: if(r>=22)schema=[b(0,'Mode'),w(2,'Temperature T0',temp),w(4,'Temperature T1',temp),w(6,'Temperature T2',temp),w(8,'Sampling interval',v=>v+' ms'),w(18,'Downclock offset',signedTemp),w(20,'Upclock offset',signedTemp)];break;
 case 0x5c: if(r>=33){for(let j=0;j<3;j++)schema.push(b(17+j,'Curve '+j+' duty',v=>v+'%'),w(21+4*j,'Curve '+j+' temperature',temp),w(23+4*j,'Curve '+j+' speed',v=>v+' RPM'));}break;
 case 0x68: if(h>=5&&r>=7){src=N;hs=[b(4,'Voltage domain HAL')];schema=[d(0,'Boot voltage',uv),...['Reliability limit','Alternate reliability limit','Overvoltage limit','Power','Boot voltage','Minimum voltage','Voltage margin','Voltage scale exponent'].map((k,i)=>idx(4+i,k+' equation index','vfe-equation'))];}break;
 case 0x6c: if(r>=24){src=N;schema=[b(0,'Device type',v=>enumv({0:'Invalid',2:'PSV'},v)),b(1,'Voltage domain'),w(2,'Settling time',v=>v+' µs')];}break;
 case 0x70: if(r>=5&&h>=5){src=N;hs=[idx(4,'Core V/F sequence policy index','voltage-policy')];schema=[b(0,'Policy type',v=>enumv(typeRail,v))];}break;
 case 0x74: if(r>=5&&h>=6){src=N;hs=[w(4,'Base sampling period')];schema=['PCIe','Graphics','Memory system','Display','GC6'].map((k,i)=>idx(i,k+' policy index'));}break;
 case 0x80: if(r>=4&&h>=8){src=N;hs=[idx(4,'Default entry'),w(5,'Idle threshold',v=>v+' µs'),b(7,'Adaptive GR multiplier')];schema=[d(0,'Feature mask',raw),mask(0,'GR power feature',0),mask(0,'GR RPPG',4)];}break;
 case 0x84: if(r>=8&&h>=7){src=N;hs=[idx(4,'Default entry'),w(5,'Idle threshold',v=>v+' µs')];schema=[d(0,'Feature mask',raw),mask(0,'MS power feature',0),mask(0,'MS SWASR',2),mask(0,'MS clock gating',3),mask(0,'MS RPPG',5),w(4,'Dynamic current logic code'),w(6,'Dynamic current SRAM code')];}break;
 }
 const kind=({40:'power-sensor',44:'power-policy',60:'power-channel',104:'voltage-rail',108:'voltage-device',112:'voltage-policy'})[slot];if(kind)registry?.register(kind,Array.from({length:c},(_,i)=>{const p=t+h+i*r;return [0x28,0x2c,0x3c,0x6c,0x70].includes(slot)&&!(bytes[p]&15)?null:p;}));
 field(t,h,'Header · ',hs,src);
 if(h>4)put('Header record',h+' B',t,h,'完整记录可展开查看；未知字段不赋予物理含义',src);
 if(modernPolicy&&bytes[t+10]<c){const p=t+h+bytes[t+10]*r,flags=bytes[p];if(!(flags&16)){for(const [o,k] of [[2,'minimum'],[6,'rated'],[10,'maximum']])put('Header · TGP '+k,policyLimit(u32(p+o),flags),p+o,4,'TGP 策略索引指向的固件限制值',N);}}
 for(let i=0;i<c;i++){
  const p=t+h+i*r,L='Entry '+i+' · ';let extra=[];
  if(sensor)extra.push(...sensorFields(bytes,p));
  if(modernPolicy)extra.push(...policyFields(bytes,p));
  if(slot===0x3c&&v===0x20&&r>=22&&h>=6)extra.push(...topologyFields(bytes,p));
  if(slot===0x6c&&r>=24&&bytes[p]===2)extra=[f(4,3,'PSV input frequency code'),idx(7,'External device index','external-device'),f(8,3,'Minimum voltage',uv),b(11,'Operation type',v=>enumv({0:'Default',1:'Low-power steady state',2:'Low-power sleep state',3:'IPC VMIN'},v)),f(12,3,'Maximum voltage',uv),f(16,3,'Base voltage',uv),b(19,'Voltage step count'),f(20,3,'Offset scale code',v=>hex(v,6))];
  if(slot===0x70&&r>=5){const ty=bytes[p];if(ty===1||ty===4)extra=[b(1,'Voltage domain')];else if(ty===2||ty===3)extra=[b(1,'Master voltage domain'),b(2,'Slave voltage domain'),idx(3,'Minimum delta equation index','vfe-equation'),idx(4,'Maximum delta equation index','vfe-equation')];if(ty===2)extra.push(w(5,'Intermediate settling time code'),d(9,'Ramp-up step size',uv),d(13,'Ramp-down step size',uv));}
  record(p,r,L,schema.concat(extra),src);
 }
 // Relation arrays are separate records; only walk them if completely bounded.
 if((slot===0x3c&&v===0x20&&h>=6)||modernPolicy){const pos=modernPolicy?8:4,rs=bytes[t+pos],rc=bytes[t+pos+1],p=t+h+c*r;
  if((!rc||rs)&&within(p,rs*rc)){for(let i=0;i<rc;i++)record(p+i*rs,rs,'Relation '+i+' · ',[],src);
   if(modernPolicy){const vs=bytes[t+34],vc=bytes[t+35],start=p+rs*rc;if(vs&&within(start,vs*vc))for(let i=0;i<vc;i++)record(start+i*vs,vs,'Violation '+i+' · ',[],src);}
  }
 }
 return true;
}
