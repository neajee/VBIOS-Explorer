// Display only: raw report values and provenance are preserved in JSON.
import {fieldValue,localize,tr} from '../i18n/index.js';
const zh={'Table version':'表版本','Header size':'表头长度','Record size':'记录长度','Record count':'记录数量','Header record':'表头记录','Record':'记录长度','Clock record size':'时钟记录长度','Clock record count':'时钟记录数量','Variable size':'变量长度','Variable count':'变量数量','Equation size':'方程长度','Equation count':'方程数量','Polling period':'轮询周期','Boot voltage':'启动电压','Minimum voltage':'最低电压','Maximum voltage':'最高电压','Base voltage':'基础电压','Settling time':'稳定时间','Sampling interval':'采样周期','Mode':'模式','Flags':'标志位','Feature mask':'功能掩码','Temperature T0':'温度 T0','Temperature T1':'温度 T1','Temperature T2':'温度 T2','Downclock offset':'降频温度偏移','Upclock offset':'升频温度偏移','Frequency':'频率','Nominal frequency candidate':'候选标称频率','Minimum frequency candidate':'候选最低频率','Maximum frequency candidate':'候选最高频率','Minimum limit':'最低限制值','Rated limit':'额定限制值','Maximum limit':'最高限制值','Battery limit':'电池限制值','Type':'类型','Sensor class':'传感器类型','Device type':'设备类型','Policy type':'策略类型','Voltage domain':'电压域','Output minimum':'输出下限','Output maximum':'输出上限','Output unit':'输出单位','Variable index':'变量索引','Next equation index':'下一方程索引','Idle threshold':'空闲阈值','Current correction offset':'电流校正偏移','DP lanes':'DP 通道数量','DP link rate':'DP 链路速率'};
export function displayName(lang,name){
 if(lang!=='zh')return localize(lang,name);
 return name.split(' · ').map(s=>zh[s]??s.replace(/^Unknown (\+0x[\da-f]+)$/i,'未知字段 $1').replace(/^Entry (\d+)$/,'记录 $1').replace(/^Variable (\d+)$/,'变量 $1').replace(/^Equation (\d+)$/,'方程 $1').replace(/^Relation (\d+)$/,'关联记录 $1').replace(/^Clock (\d+)$/,'时钟 $1').replace(/^Curve (\d+) duty$/,'曲线 $1 占空比').replace(/^Curve (\d+) temperature$/,'曲线 $1 温度').replace(/^Curve (\d+) speed$/,'曲线 $1 转速').replace(/^Param(?:eter)? (\d+)$/,'参数 $1')).join(' · ');
}
const pureHex=/^0x[\da-f]+$/i;
export const isDirectoryPointer=f=>f.target!=null&&pureHex.test(String(f.value));
const quantities=/^(?:Header size|Record size|Record count|Variable size|Variable count|Equation size|Equation count|Clock record size|Clock record count|DP lanes|表头长度|记录长度|记录数量|条目数|数量|实际长度|最大长度)$/i;
export function displayValue(lang,f,{pointerLabel=true}={}){
 const raw=String(f.value??''),key=f.key.split(' · ').at(-1);
 if(raw==='NULL')return tr(lang,'nullValue');
 if(pointerLabel&&isDirectoryPointer(f))return tr(lang,'located');
 if((/^Unknown \+0x[\da-f]+$/i.test(key)||/未确认字段含义；原始整数/.test(f.note||''))&&pureHex.test(raw))return BigInt(raw).toString(10)+' '+tr(lang,'rawInteger');
 if(quantities.test(key)&&pureHex.test(raw))return BigInt(raw).toString(10);
 const volts=raw.match(/^(-?\d+) µV \((-?\d+(?:\.\d+)?) mV\)$/);
 if(volts)return String(Number(volts[2]))+' mV';
 return fieldValue(lang,f);
}
