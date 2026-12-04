// Version-specific read-only VFE and PMGR decoders.
// NVIDIA nvgpu bios.h and PMU consumers; float representation cross-checked on GP104.
import {hex} from './format.js';
const f=(offset,width,key,format=v=>v)=>({offset,width,key,format});
const b=(o,k,fmt)=>f(o,1,k,fmt),w=(o,k,fmt)=>f(o,2,k,fmt),d=(o,k,fmt)=>f(o,4,k,fmt);
const link=(f,ref)=>({...f,ref});
const raw=v=>hex(v,8),idx=v=>v===255?'0xFF (N/A)':'#'+v;
const bool=v=>v?'Enabled (1)':'Disabled (0)';
const enumv=(m,v)=>m[v]?m[v]+' ('+hex(v,2)+')':hex(v,2);
const scratch=new DataView(new ArrayBuffer(4));
export function float32(v){scratch.setUint32(0,v,true);return scratch.getFloat32(0,true);}
const precision=v=>String(Number(v.toPrecision(9)));
const fl=(v,u='',s=1)=>Number.isFinite(float32(v))?precision(float32(v)/s)+(u?' '+u:''):'Non-finite ('+raw(v)+')';
const bound=(v,side,u='',s=1)=>v===(side==='min'?0xff7fffff:0x7f7fffff)?'Unbounded':fl(v,u,s);
const vt={0:'Disabled',1:'Frequency',2:'Voltage',3:'Sensed temperature',4:'Sensed fuse field',5:'Product',6:'Sum',7:'Caller specified'};
const et={0:'Disabled',1:'Quadratic',2:'Min/max',3:'Compare',4:'Fixed-point quadratic',5:'Fixed-point min/max',6:'Equation scalar'};
const ot={0:'Unitless',1:'MHz',2:'µV',3:'V/F gain',4:'µV delta',5:'Reserved',6:'Work type',7:'Utilization ratio',8:'Normalized FB work',9:'mW',10:'Power/utilization slope',11:'VIN code',12:'Threshold'};
const inputUnit=t=>t===1?['MHz',1]:t===2?['mV',1000]:t===3?['°C',1]:['',1];
const outputUnit=t=>t===1?['MHz',1]:t===2||t===4?['mV',1000]:t===9?['W',1000]:['',1];
const ref=(v,n)=>v===255||v<n?idx(v):'#'+v+' (out of range)';
export function vfeVariableSchema(ty,count){
 const a=[b(0,'Type',v=>enumv(vt,v))];
 if(!ty||!Object.hasOwn(vt,ty))return a;
 const [u,s]=inputUnit(ty);
 a.push(d(1,'Output minimum',v=>bound(v,'min',u,s)),d(5,'Output maximum',v=>bound(v,'max',u,s)));
 if(ty===1)a.push(b(9,'Clock domain available',v=>bool(v&1)),link(b(10,'Clock domain index',idx),'clock-domain'));
 if(ty===3)a.push(b(9,'Thermal channel index',idx),b(10,'Positive hysteresis',v=>v+' °C'),b(11,'Negative hysteresis',v=>v+' °C'));
 if(ty===4)a.push(b(9,'Fuse field ID',v=>hex(v,2)),b(10,'Fuse version field ID',v=>hex(v,2)),b(11,'Expected version'),b(12,'Use default on version mismatch',v=>bool(v&1)),b(12,'Signed fuse encoding',v=>bool(v&2)),b(12,'Version comparison mode',v=>v&4?'Mask':'Exact'),d(13,'Default fuse value'),d(17,'Correction scale code'),d(21,'Correction offset',v=>v|0));
 if(ty===5||ty===6)a.push(link(b(9,'Input variable 0',v=>ref(v,count)),'vfe-variable'),link(b(10,'Input variable 1',v=>ref(v,count)),'vfe-variable'));
 if(ty===7)a.push(b(9,'Caller UID'));
 return a;
}
export function vfeEquationSchema(ty,unit,vc,ec,inputType){
 const a=[b(0,'Type',v=>enumv(et,v))];if(!ty||!Object.hasOwn(et,ty))return a;
 const [u,s]=outputUnit(unit);
 a.push(link(b(1,'Variable index',v=>ref(v,vc)),'vfe-variable'),link(b(2,'Next equation index',v=>ref(v,ec)),'vfe-equation'),b(23,'Output unit',v=>enumv(ot,v&15)));
 // nvgpu skips fixed-point types. Keep their encodings rather than inventing a scale.
 if(ty===4||ty===5){a.push(d(3,'Fixed-point minimum code',raw),d(7,'Fixed-point maximum code',raw),d(11,'Param 0',raw),d(15,'Param 1',raw),d(19,'Param 2',raw));return a;}
 a.push(d(3,'Output minimum',v=>bound(v,'min',u,s)),d(7,'Output maximum',v=>bound(v,'max',u,s)));
 if(ty===1)a.push(d(11,'Coefficient C0',v=>fl(v)),d(15,'Coefficient C1',v=>fl(v)),d(19,'Coefficient C2',v=>fl(v)));
 if(ty===2)a.push(link(b(11,'Input equation 0',v=>ref(v,ec)),'vfe-equation'),link(b(12,'Input equation 1',v=>ref(v,ec)),'vfe-equation'),b(13,'Selection mode',v=>v&1?'Maximum':'Minimum'));
 if(ty===3){const [iu,is]=inputUnit(inputType);a.push(d(11,'Comparison threshold',v=>fl(v,iu,is)),link(b(15,'True equation index',v=>ref(v,ec)),'vfe-equation'),link(b(16,'False equation index',v=>ref(v,ec)),'vfe-equation'),b(17,'Comparison operator',v=>enumv({0:'=',1:'≥',2:'>'},v&7)));}
 if(ty===6)a.push(link(b(11,'Equation to scale',v=>ref(v,ec)),'vfe-equation'));
 return a;
}
export function sensorFields(bytes,p){
 const a=[b(0,'Sensor class',v=>enumv({1:'I2C'},v&15))];if((bytes[p]&15)!==1)return a;
 const fixed=Boolean(bytes[p+2]&1),resistance=v=>precision(v/(fixed?256:1))+' mΩ';
 return a.concat([link(b(1,'I²C device index',idx),'external-device'),b(2,'Shunt Q8.8 encoding',v=>bool(v&1)),w(5,'Shunt 0 resistance',resistance),w(7,'Shunt 1 resistance',resistance),w(9,'Shunt 2 resistance',resistance),w(11,'INA3221 configuration',v=>hex(v,4)),w(13,'INA3221 mask enable',v=>hex(v,4)),b(15,'GPIO function',v=>hex(v,2)),w(17,'Current correction slope code'),w(19,'Current correction offset',v=>(v<<16)>>16)]);
}
export const policyLimit=(v,flags)=>precision(v/1000)+(flags&16?' A':' W');
export function policyFields(bytes,p){
 const flags=bytes[p],limit=v=>policyLimit(v,flags);
 const a=[b(0,'Policy class',v=>enumv({5:'Hardware threshold'},v&15)),b(0,'Limit unit',v=>v&16?'mA':'mW'),d(2,'Minimum limit',limit),d(6,'Rated limit',limit),d(10,'Maximum limit',limit),d(30,'Battery limit',limit),b(34,'Full deflection limit',v=>bool(v&1)),b(34,'Integral control',v=>bool(v&2)),b(34,'Filter type',v=>enumv({0:'None',1:'Block',2:'Moving average',3:'IIR'},(v>>>2)&15))];
 if((flags&15)===5){a.push(b(14,'Hardware threshold index',idx),b(16,'Low threshold enabled',v=>bool(v&1)));if(bytes[p+16]&1)a.push(b(15,'Low threshold index',idx),w(18,'Low threshold value code'));}
 return a;
}
export function topologyFields(bytes,p){
 const a=[b(0,'Channel class',v=>enumv({1:'Sensor'},v&15))];if((bytes[p]&15)===1)a.push(d(2,'Fixed voltage',v=>v/1000+' mV'),d(6,'Current correction slope code'),d(10,'Current correction offset',v=>v|0),link(b(14,'Power sensor index',idx),'power-sensor'),b(15,'Sensor provider index',idx));return a;
}
