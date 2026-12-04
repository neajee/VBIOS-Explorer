// Read-only BIT P subtable schemas. Each field is an independent interpretation
// of public NVIDIA nvgpu definitions or envytools nvbios/power.c. No cross-version guesses.
import {hex} from './format.js';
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
const idx=(o,k)=>b(o,k,index);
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
 const {b:bytes,u16,u32,ok,add}=ctx,g='性能 / 功耗',P='P v2 · '+name+' · ';
 const within=(p,n=1)=>ok(p,n)&&p>=t&&p+n<=limit;
 const put=(k,v,p,s,n='',src=E)=>add(g,P+k,v,p,s,n,null,src);
 const read=(p,s)=>s===1?bytes[p]:s===2?u16(p):u32(p);
 const slice=(p,s)=>Array.from(bytes.subarray(p,p+Math.min(s,32)),v=>v.toString(16).padStart(2,'0').toUpperCase()).join(' ')+(s>32?' …':'');
 const field=(p,n,L,schema,src)=>{for(const x of schema)if(x.offset+x.width<=n)put(L+x.key,x.format(read(p+x.offset,x.width)),p+x.offset,x.width,'',src);};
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
  for(let i=0;i<c;i++){const p=t+h+i*stride,L='Entry '+i+' · ';record(p,r,L,[b(0,'P-State candidate',v=>hex(v,2)),b(1,'Flags',v=>hex(v,2)),b(2,'Parameter code')],'GP104 sample layout');for(let j=0;j<n;j++){const q=p+r+j*s;record(q,s,L+'Clock '+j+' · ',[w(0,'Nominal frequency candidate',v=>(v&0x3fff)+' MHz'),d(2,'Clock parameter',raw),d(2,'Minimum frequency candidate',v=>(v&0x3fff)+' MHz'),d(2,'Maximum frequency candidate',v=>((v>>>14)&0x3fff)+' MHz')],'GP104 sample layout / nvgpu 0x60 reference');}}return true;
 }
 // Header-only PERF TEST SPEC, confirmed by envytools; no fabricated record count.
 if(slot===0x44){if(v!==0x10||h<2||!within(t,h))return reject();put('Table version',hex(v,2),t,1);put('Header size',h+' B',t+1,1);put('Header record',h+' B',t,h,'完整记录可展开查看；未知字段不赋予物理含义');return true;}
 // vP-state v0x20 uses a different subentry order than v0x10.
 if(slot===0x38&&v===0x20){
  if(!within(t,6))return reject();const r=bytes[t+2],c=bytes[t+3],n=bytes[t+4],s=bytes[t+5],stride=r+n*s;
  if(h<16||r<1||(n&&s<4)||!within(t,h+c*stride))return reject();metadata(h,r,c);
  field(t,h,'Header · ',[idx(6,'Boost index'),idx(7,'Turbo boost index'),idx(8,'Rated TDP index'),idx(12,'VRHOT index'),idx(13,'Battery limit index')],E);
  for(let i=0;i<c;i++){const p=t+h+i*stride,L='Entry '+i+' · ';record(p,r,L,[b(0,'P-State',v=>v===255?'0xFF (N/A)':'P'+v)]);for(let j=0;j<n;j++){const q=p+r+j*s;record(q,s,L+'Clock '+j+' · ',[w(2,'Frequency',v=>v*4+' MHz')]);}}return true;
 }
 // Continuous V/F equations v0x30 has two distinct arrays, not fixed records.
 if(slot===0x20&&v===0x30){
  if(!within(t,7))return reject();const vr=bytes[t+2],vc=bytes[t+3],er=bytes[t+4],ec=bytes[t+5];
  if(h<7||vr<25||er<24||!within(t,h+vr*vc+er*ec))return reject();
  put('Table version',hex(v,2),t,1,'',N);field(t,h,'Header · ',[b(1,'Header size'),b(2,'Variable size'),b(3,'Variable count'),b(4,'Equation size'),b(5,'Equation count'),b(6,'Polling period',v=>v+' ms')],N);
  for(let i=0;i<vc;i++){const p=t+h+i*vr,L='Variable '+i+' · ',ty=bytes[p];const schema=[b(0,'Type',v=>enumv({0:'Disabled',1:'Frequency',2:'Voltage',3:'Sensed temperature',4:'Sensed fuse field',5:'Product',6:'Sum',7:'Caller specified'},v)),d(1,'Output minimum',raw),d(5,'Output maximum',raw),...Array.from({length:4},(_,j)=>d(9+4*j,'Param '+j,raw))];
   if(ty===1)schema.push(b(10,'Clock domain index',index));if(ty===3)schema.push(idx(9,'Thermal channel index'));if(ty===4)schema.push(b(9,'Fuse field ID',v=>hex(v,2)));if(ty===5||ty===6)schema.push(idx(9,'Input variable 0'),idx(10,'Input variable 1'));record(p,vr,L,schema,N);}
  for(let i=0;i<ec;i++){const p=t+h+vc*vr+i*er,L='Equation '+i+' · ',ty=bytes[p];const schema=[b(0,'Type',v=>enumv({0:'Disabled',1:'Quadratic',2:'Min/max',3:'Compare',4:'Fixed-point quadratic',5:'Fixed-point min/max',6:'Equation scalar'},v)),idx(1,'Variable index'),idx(2,'Next equation index'),d(3,'Output minimum',raw),d(7,'Output maximum',raw),d(11,'Param 0',raw),d(15,'Param 1',raw),d(19,'Param 2',raw),b(23,'Output unit',v=>enumv({0:'Unitless',1:'MHz',2:'µV',4:'µV delta',9:'mW'},v&15))];if(ty===2||ty===5)schema.push(idx(11,'Input equation 0'),idx(12,'Input equation 1'));record(p,er,L,schema,N);}return true;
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
 case 0x28: if(sensor){src=N;hs=[d(4,'Board adjustment script pointer',raw)];schema=[b(0,'Flags',v=>hex(v,2)),d(1,'Class parameter',raw),...Array.from({length:4},(_,i)=>d(5+4*i,'Sensor parameter '+i,raw))];}break;
 case 0x2c: if(modernPolicy){src=N;hs=[w(4,'Base sample period'),w(6,'Minimum client sample period'),b(8,'Relation record size'),b(9,'Relation count'),idx(10,'TGP policy index'),idx(11,'RTP policy index'),idx(12,'MXM policy index'),idx(13,'D-notifier policy index'),d(14,'D2 limit'),d(18,'D3 limit'),d(22,'D4 limit'),d(26,'D5 limit'),b(30,'Low sampling multiplier'),idx(31,'Power target policy index'),idx(32,'Power target floor index'),idx(33,'SMBus policy index')];schema=[b(0,'Flags',v=>hex(v,2)),idx(1,'Channel index'),d(2,'Minimum limit'),d(6,'Rated limit'),d(10,'Maximum limit'),d(30,'Battery limit'),b(34,'Flags 1',v=>hex(v,2)),b(35,'Past length'),b(36,'Next length'),w(37,'Minimum ratio code'),w(39,'Maximum ratio code'),b(41,'Sample multiplier'),d(42,'Filter parameter',raw)];}break;
 case 0x3c: if(v===0x20&&r>=22&&h>=6){src=N;hs=[b(4,'Relation record size'),b(5,'Relation count')];schema=[b(0,'Flags',v=>hex(v,2)),b(1,'Power rail ID',v=>hex(v,2)),d(2,'Parameter 0',raw),d(6,'Current correction slope',raw),d(10,'Current correction offset',v=>v|0),d(14,'Parameter 1',raw),d(18,'Parameter 2',raw)];}break;
 case 0x48: if(r>=5&&h>=9){src=N;hs=['GPU average','GPU maximum','Board','Memory','Power supply'].map((k,i)=>idx(4+i,k+' channel index'));schema=[b(0,'Class',v=>enumv({1:'Device'},v)),idx(1,'Sensor device index'),idx(2,'Provider index'),b(3,'Parameter 2'),b(4,'Flags',v=>hex(v,2))];}break;
 case 0x50: if(r>=22)schema=[b(0,'Mode'),w(2,'Temperature T0',temp),w(4,'Temperature T1',temp),w(6,'Temperature T2',temp),w(8,'Sampling interval',v=>v+' ms'),w(18,'Downclock offset',signedTemp),w(20,'Upclock offset',signedTemp)];break;
 case 0x5c: if(r>=33){for(let j=0;j<3;j++)schema.push(b(17+j,'Curve '+j+' duty',v=>v+'%'),w(21+4*j,'Curve '+j+' temperature',temp),w(23+4*j,'Curve '+j+' speed',v=>v+' RPM'));}break;
 case 0x68: if(h>=5&&r>=7){src=N;hs=[b(4,'Voltage domain HAL')];schema=[d(0,'Boot voltage',uv),...['Reliability limit','Alternate reliability limit','Overvoltage limit','Power','Boot voltage','Minimum voltage','Voltage margin','Voltage scale exponent'].map((k,i)=>idx(4+i,k+' equation index'))];}break;
 case 0x6c: if(r>=24){src=N;schema=[b(0,'Device type',v=>enumv({0:'Invalid',2:'PSV'},v)),b(1,'Voltage domain'),w(2,'Settling time',v=>v+' µs'),...Array.from({length:5},(_,i)=>d(4+4*i,'Param '+i,raw))];}break;
 case 0x70: if(r>=5&&h>=5){src=N;hs=[idx(4,'Core V/F sequence policy index')];schema=[b(0,'Policy type',v=>enumv(typeRail,v)),...Array.from({length:4},(_,i)=>d(1+4*i,'Param '+i,raw))];}break;
 case 0x74: if(r>=5&&h>=6){src=N;hs=[w(4,'Base sampling period')];schema=['PCIe','Graphics','Memory system','Display','GC6'].map((k,i)=>idx(i,k+' policy index'));}break;
 case 0x80: if(r>=4&&h>=8){src=N;hs=[idx(4,'Default entry'),w(5,'Idle threshold',v=>v+' µs'),b(7,'Adaptive GR multiplier')];schema=[d(0,'Feature mask',raw),mask(0,'GR power feature',0),mask(0,'GR RPPG',4)];}break;
 case 0x84: if(r>=8&&h>=7){src=N;hs=[idx(4,'Default entry'),w(5,'Idle threshold',v=>v+' µs')];schema=[d(0,'Feature mask',raw),mask(0,'MS power feature',0),mask(0,'MS SWASR',2),mask(0,'MS clock gating',3),mask(0,'MS RPPG',5),w(4,'Dynamic current logic code'),w(6,'Dynamic current SRAM code')];}break;
 }
 field(t,h,'Header · ',hs,src);
 if(h>4)put('Header record',h+' B',t,h,'完整记录可展开查看；未知字段不赋予物理含义',src);
 for(let i=0;i<c;i++){
  const p=t+h+i*r,L='Entry '+i+' · ';let extra=[];
  if(slot===0x6c&&r>=24&&bytes[p]===2)extra=[d(4,'PSV input frequency code',v=>v&0xffffff),b(7,'External device index',index),d(8,'Minimum voltage',v=>uv(v&0xffffff)),b(11,'Operation type',v=>enumv({0:'Default',1:'Low-power steady state',2:'Low-power sleep state',3:'IPC VMIN'},v)),d(12,'Maximum voltage',v=>uv(v&0xffffff)),d(16,'Base voltage',v=>uv(v&0xffffff)),b(19,'Voltage step count'),d(20,'Offset scale code',v=>hex(v&0xffffff,6))];
  if(slot===0x70&&r>=5){const ty=bytes[p];if(ty===1||ty===4)extra=[b(1,'Voltage domain')];else if(ty===2||ty===3)extra=[b(1,'Master voltage domain'),b(2,'Slave voltage domain'),idx(3,'Minimum delta equation index'),idx(4,'Maximum delta equation index')];if(ty===2)extra.push(w(5,'Intermediate settling time code'),d(9,'Ramp-up step size',uv),d(13,'Ramp-down step size',uv));}
  record(p,r,L,schema.concat(extra),src);
 }
 // Relation arrays are separate records; only walk them if completely bounded.
 if((slot===0x3c&&v===0x20&&h>=6)||modernPolicy){const pos=modernPolicy?8:4,rs=bytes[t+pos],rc=bytes[t+pos+1],p=t+h+c*r;if(rs&&within(p,rs*rc))for(let i=0;i<rc;i++)record(p+i*rs,rs,'Relation '+i+' · ',[],src);}
 return true;
}
