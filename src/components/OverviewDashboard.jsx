import {useMemo} from 'react';
import {overviewEntries,pstateChart,differenceMetrics,SLOT_COLORS} from '../core/multi-overview.js';
const COLORS=['#5277db','#159d94','#d89b43','#a484d7','#8594a7','#d06e74','#4b9ccd','#839b54'];
const num=n=>Number.isFinite(n)?Number(n.toPrecision(6)).toLocaleString('en-US'):'—';
const kib=n=>num(n/1024)+' KiB';
const hex=n=>'0x'+n.toString(16).toUpperCase();
const imageName=(type,zh)=>type===null?(zh?'未归属区':'Unmapped'):({0:'Legacy x86',3:'EFI / GOP',112:'NBSI',224:'FwSec'})[type]??hex(type);
function Panel({title,sub,children,wide=false}){return <section className={'overview-panel'+(wide?' overview-wide':'')}><h2>{title}</h2>{sub&&<p className="overview-sub">{sub}</p>}{children}</section>;}
function Bars({items,unit=''}){const max=Math.max(1,...items.map(i=>i.value));return <div className="overview-bars">{items.map((r,i)=><div className="overview-bar-row" key={r.name}><span>{r.name}</span><div className="overview-track"><div style={{width:Math.max(0,r.value/max*100)+'%',background:r.color??COLORS[i%COLORS.length]}}/></div><strong>{num(r.value)} {unit}</strong></div>)}</div>;}
function Plot({series,xUnit='',unit='',zero=false}){
 const all=series.flatMap(s=>s.points).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));if(!all.length)return null;
 let lo=Math.min(...all.map(p=>p.y)),hi=Math.max(...all.map(p=>p.y));if(zero)lo=Math.min(0,lo);if(lo===hi){const pad=Math.max(Math.abs(lo)*.04,1);lo-=pad;hi+=pad;}
 const a=Math.min(...all.map(p=>p.x)),z=Math.max(...all.map(p=>p.x)),X=x=>64+(x-a)/(z-a||1)*472,Y=y=>176-(y-lo)/(hi-lo)*146;
 return <div className="overview-plot"><svg viewBox="0 0 560 220" role="img" aria-label={unit+' / '+xUnit}>{[0,1,2,3,4].map(i=>{const y=176-i*36.5;return <g key={i}><line x1="64" x2="536" y1={y} y2={y} stroke="currentColor" opacity=".13"/><text x="58" y={y+4} textAnchor="end">{num(lo+(hi-lo)*i/4)}</text></g>})}{series.map((s,i)=><g key={s.name}><polyline points={s.points.map(p=>X(p.x)+','+Y(p.y)).join(' ')} fill="none" stroke={s.color??COLORS[i%COLORS.length]} strokeWidth="2.3" strokeLinejoin="round"/>{s.points.length<12&&s.points.map((p,j)=><circle key={j} cx={X(p.x)} cy={Y(p.y)} r="3" fill={s.color??COLORS[i%COLORS.length]}/>)}</g>)}<text x="64" y="18">{unit}</text><text x="64" y="202">{num(a)} {xUnit}</text><text x="536" y="202" textAnchor="end">{num(z)} {xUnit}</text></svg><div className="overview-legend">{series.map((s,i)=><span key={s.name}><i style={{background:s.color??COLORS[i%COLORS.length]}}/>{s.name}</span>)}</div></div>;
}

const IMAGE_COLORS={0:'#5277db',3:'#159d94',112:'#a484d7',224:'#d89b43'};
function Legend({entries}){return <div className="overview-legend">{entries.map(e=><span key={e.slot}><i style={{background:SLOT_COLORS[e.slot]}}/>ROM {e.slot}</span>)}</div>;}
function GroupBars({rows,entries,unit=''}){const max=Math.max(1,...rows.flatMap(r=>entries.map(e=>r.values[e.slot])).filter(Number.isFinite));
 return <div className="multi-bars">{rows.map(r=><div key={r.name} className="multi-bar-group"><span className="multi-bar-title">{r.name}</span><div className="multi-bar-series">{entries.map(e=>{const v=r.values[e.slot];return <div className="multi-bar-line" key={e.slot}><span>{e.slot}</span><div className="overview-track">{Number.isFinite(v)&&v>=0&&<div style={{width:v/max*100+'%',background:SLOT_COLORS[e.slot]}}/>}</div><strong>{num(v)}{Number.isFinite(v)&&unit?' '+unit:''}</strong></div>})}</div></div>)}</div>;
}
// One SVG, with independent P-State blocks. Each block has domain positions 0–7.
// Incompatible layouts occupy separate lanes within this same figure.
function PstatePlot({chart,entries,lang}){
 const zh=lang==='zh',L=(a,b)=>zh?a:b,{groups,lanes,max,common}=chart;
 if(!groups.length)return null;
 const left=66,step=Math.max(112,Math.min(220,1000/groups.length)),width=left+step*groups.length+18,laneHeight=210,height=lanes.length*laneHeight+46;
 const top=28,plotHeight=142,y=(value,lane)=>lane*laneHeight+top+plotHeight-value/max*plotHeight;
 const x=(i,d)=>left+i*step+12+d*(step-24)/7;
 const label=g=>(g.code<=15?'P'+(15-g.code):'0x'+g.code.toString(16).toUpperCase())+(g.occurrence>1?' ('+g.occurrence+')':'');
 return <div className="pstate-figure" data-state-count={groups.length}>
  <div className="pstate-scroll"><svg className="pstate-svg" viewBox={'0 0 '+width+' '+height} style={{minWidth:width+'px'}} role="img" aria-label={L('全部性能档位频率编码对照','All P-State clock encodings')}>
   {lanes.map((lane,li)=><g key={lane.slots.join('')} data-rom-lane={lane.slots.join('')}>
    <text x="12" y={li*laneHeight+15}>{common?'MHz':lane.slots[0]+' · MHz'}</text>
    {[0,1,2,3,4].map(t=><g key={t}><line x1={left} x2={width-18} y1={y(max*t/4,li)} y2={y(max*t/4,li)} stroke="currentColor" opacity=".12"/><text x={left-7} y={y(max*t/4,li)+4} textAnchor="end">{num(max*t/4)}</text></g>)}
    {groups.map((g,i)=><g key={g.key} data-pstate={label(g)}>
     {i>0&&<line x1={left+i*step} x2={left+i*step} y1={li*laneHeight+top} y2={li*laneHeight+top+plotHeight+22} stroke="currentColor" opacity=".17" strokeDasharray="3 4"/>}
     {g.series.filter(s=>lane.slots.includes(s.slot)).map(s=><g key={s.slot} data-rom-series={s.slot} stroke={SLOT_COLORS[s.slot]}>
      {s.points.slice(1).map((p,j)=>p.domain===s.points[j].domain+1?<line key={p.domain} x1={x(i,s.points[j].domain)} y1={y(s.points[j].value,li)} x2={x(i,p.domain)} y2={y(p.value,li)} strokeWidth="1.8"/>:null)}
      {s.points.map(p=><circle key={p.domain} cx={x(i,p.domain)} cy={y(p.value,li)} r="2.4" fill={SLOT_COLORS[s.slot]} stroke="none"/>)}
     </g>)}
     {[0,1,2,3,4,5,6,7].map(d=><text key={d} x={x(i,d)} y={li*laneHeight+top+plotHeight+14} textAnchor="middle" className="domain-tick">{d}</text>)}
     <text x={left+i*step+step/2} y={li*laneHeight+top+plotHeight+33} textAnchor="middle" fontWeight="600">{label(g)}</text>
    </g>)}
   </g>)}
   <text x={width/2} y={height-10} textAnchor="middle">{L('性能档位 / 时钟域编号','P-State / clock domain index')}</text>
  </svg></div><Legend entries={entries.filter(e=>e.m?.states?.length)}/>
 </div>;
}
// Signed frequency offsets need a zero axis; never use absolute-value-only bars.
function SignedBars({rows,entries,unit}){
 const max=Math.max(1,...rows.flatMap(r=>entries.map(e=>r.values[e.slot])).filter(Number.isFinite).map(Math.abs));
 return <div className="multi-bars">{rows.map(r=><div key={r.name} className="multi-bar-group"><span className="multi-bar-title">{r.name}</span><div className="multi-bar-series">{entries.map(e=>{const v=r.values[e.slot];return <div className="multi-bar-line" key={e.slot}><span>{e.slot}</span><div className="overview-track" style={{position:'relative'}}><div style={{position:'absolute',left:'50%',top:0,bottom:0,width:'1px',background:'currentColor',opacity:.4}}/>{Number.isFinite(v)&&<div style={{position:'absolute',top:0,bottom:0,left:(v<0?50-Math.abs(v)/max*50:50)+'%',width:Math.abs(v)/max*50+'%',background:SLOT_COLORS[e.slot]}}/>}</div><strong>{Number.isFinite(v)?(v>0?'+':'')+num(v)+' '+unit:'—'}</strong></div>})}</div></div>)}</div>;
}
function StaticPowerPanels({entries,lang}){
 const zh=lang==='zh',L=(a,b)=>zh?a:b;
 const fc=entries.filter(e=>e.staticPower?.factory?.reviewed);
 const rows=['A0','A1','B0','B1'].map((id,i)=>({name:[L('A0 · 核心偏移候选','A0 · GPC offset candidate'),L('A1 · 显存偏移候选','A1 · Memory offset candidate'),L('B0 · 时钟角色未确认','B0 · Unverified clock role'),L('B1 · 额定 Boost 候选','B1 · Rated boost candidate')][i],values:Object.fromEntries(fc.map(e=>{const row=e.staticPower.factory.rows.find(x=>x.id===id);return [e.slot,row?.flag===1?row.mhz:undefined]}))}));
 const hasValues=rs=>rs.some(r=>Object.values(r.values).some(Number.isFinite));
 const thermal=entries.filter(e=>e.staticPower?.thermal?.rows.some(r=>r.policyClass>=1&&r.policyClass<=5));
 return <>
 {hasValues(rows.slice(0,2))&&<Panel title={L('出厂频率偏移','Factory clock offsets')} sub={L('BIT P+0x98 · 有符号 MHz；仅启用记录，物理域名称为现代布局候选','BIT P+0x98 · signed MHz; enabled records only, clock names are modern-layout candidates')}><Legend entries={entries}/><SignedBars rows={rows.slice(0,2)} entries={entries} unit="MHz"/></Panel>}
 {hasValues(rows.slice(2))&&<Panel title={L('出厂时钟设置','Factory clock settings')} sub={L('BIT P+0x98 · 固件声明，非实时 Boost','BIT P+0x98 · firmware declarations, not live boost')}><Legend entries={entries}/><GroupBars rows={rows.slice(2)} entries={entries} unit="MHz"/></Panel>}
 {thermal.length>0&&<Panel wide title={L('温度策略','Thermal policies')} sub={L('BIT P+0x50 · 已核对布局的静态温度三元组；不同 ROM 独立展示，不推测阈值角色','BIT P+0x50 · reviewed static temperature triplets; independent ROMs, no inferred threshold roles')}>
 {thermal.map(e=>{const m=e.staticPower.thermal;const series=m.rows.filter(r=>r.policyClass>=1&&r.policyClass<=5).map(r=>({name:'ROM '+e.slot+' · #'+r.index+(m.maxTempIndex===r.index?' · '+L('最高工作温度策略','Maximum operating temperature policy'):''),color:SLOT_COLORS[e.slot],points:r.temperatures.map((y,x)=>({x,y}))}));return <div key={e.slot} className="multi-image"><b style={{color:SLOT_COLORS[e.slot]}}>ROM {e.slot}</b><Plot series={series} xUnit="T0–T2" unit="°C"/></div>})}</Panel>}
 </>;
}
export default function OverviewDashboard({roms,lang}){
 const zh=lang==='zh',L=(a,b)=>zh?a:b;
 const entries=useMemo(()=>overviewEntries(roms),[roms]);
 const differences=useMemo(()=>differenceMetrics(entries),[entries]);
 const multi=entries.length>1,maxSize=Math.max(1,...entries.map(e=>e.rom.bytes.length));
 const pstate=useMemo(()=>pstateChart(entries),[entries]);
 const fanIds=[...new Set(entries.flatMap(e=>e.m?.fan.map(f=>f.id)??[]))].slice(0,4);
 const power=['min','rated','max'].map((k,i)=>({name:[L('最低','Minimum'),L('额定','Rated'),L('最高','Maximum')][i],values:Object.fromEntries(entries.map(e=>[e.slot,e.tgp?.[k]]))}));
 return <div className="overview-dashboard" data-rom-count={entries.length} aria-label={L('固件可视化','Firmware visualization')}>
 {multi&&<div className="overview-wide multi-file-legend">{entries.map(e=><span key={e.slot} data-rom-slot={e.slot}><i style={{background:SLOT_COLORS[e.slot]}}/><b>ROM {e.slot}</b> · {e.rom.name}{e.slot==='A'?' · '+L('基准','Baseline'):''}</span>)}</div>}
 <p className="overview-notice overview-wide">{L('固件声明值与候选解码 · 非实时硬件监测','Firmware declarations and candidate decoding · Not live telemetry')}</p>
 {multi&&<Panel wide title={L('与 A 的差异','Differences from A')} sub={L('字段按名称与出现顺序匹配；字节按同文件偏移比较','Fields matched by name and occurrence; bytes compared at equal offsets')}><div className="multi-diff-cards">{differences.map(d=><div className="multi-diff-card" key={d.slot} style={{borderLeftColor:SLOT_COLORS[d.slot]}}><b>A ↔ {d.slot}</b><strong>{num(d.fields)} <small>{L('字段','fields')}</small></strong><span>{num(d.bytes)} B · {num(d.bytes/d.range*100)}%</span></div>)}</div></Panel>}
 <Panel title={L('ROM 镜像布局','ROM image layout')} sub={L('共用文件字节比例尺','Shared file-byte scale')} wide>
 {entries.map(e=><div key={e.slot} className="multi-image">{multi&&<strong style={{color:SLOT_COLORS[e.slot]}}>ROM {e.slot} · {kib(e.rom.bytes.length)}</strong>}<div className="overview-image-strip" role="img" aria-label={'ROM '+e.slot+' image layout'}>{e.segments.map(s=><div key={s.base} style={{flexBasis:s.length/maxSize*100+'%',background:IMAGE_COLORS[s.type]??'var(--line)'}}/>)}</div><div className="overview-image-legend">{e.segments.map(s=><span key={s.base}><i style={{background:IMAGE_COLORS[s.type]??'var(--line)'}}/>{imageName(s.type,zh)} · {hex(s.base)} · {kib(s.length)}</span>)}</div></div>)}</Panel>
 {power.some(row=>Object.values(row.values).some(Number.isFinite))&&<Panel title={L('TGP 功耗限制','TGP power limits')} sub={L('唯一识别的 W 单位策略；非实测功耗','Uniquely identified watt policies, not measured power')}><Legend entries={entries}/><GroupBars rows={power} entries={entries} unit="W"/></Panel>}
 {pstate.groups.length>0&&<Panel wide title={L('性能档位频率编码','P-State clock encodings')} sub={pstate.common?L('全部 P 档合并；域 0–7 为候选 MHz，档位间不连线','All P-States · candidate MHz, domains 0–7; no lines between states'):L('全部 P 档合并；不同或未确认布局按 ROM 分层，不强制叠加','All P-States · different or unknown layouts in separate lanes')}><PstatePlot chart={pstate} entries={entries} lang={lang}/></Panel>}
 <StaticPowerPanels entries={entries} lang={lang}/>
 {fanIds.flatMap(id=>['rpm','duty'].map(key=><Panel key={id+key} title={(key==='rpm'?L('风扇温度 / 转速','Fan temperature / RPM'):L('风扇温度 / 占空比','Fan temperature / duty'))+' #'+id} sub={L('固件控制点，同编号风扇仅作结构对照','Firmware control points; same fan ID is a structural comparison')}><Plot series={entries.flatMap(e=>{const f=e.m?.fan.find(f=>f.id===id);return f?[{name:e.slot,color:SLOT_COLORS[e.slot],points:f.points.map(p=>({x:p.x,y:p[key]}))}]:[];})} xUnit="°C" unit={key==='rpm'?'RPM':'%'} zero/></Panel>))}
 {entries.some(e=>e.m?.memory.length)&&<Panel wide title={L('显存频段与时序关联','Memory ranges and timing references')} sub={L('各 ROM 独立频段；已映射索引不代表时序已验证','Per-ROM ranges; mapped references do not verify physical timings')}>
 {entries.filter(e=>e.m?.memory.length).map(e=><div key={e.slot} className="multi-image"><b style={{color:SLOT_COLORS[e.slot]}}>ROM {e.slot}</b><div className="overview-bars">{e.m.memory.slice(0,32).map(r=><div className="overview-band" key={r.id}><span>{r.lo}–{r.hi} MHz</span><div className="overview-track overview-stacked">{r.refs.map(x=><div key={x.group} style={{flex:1,background:x.index===255?'var(--line)':x.offset==null?COLORS[5]:COLORS[1]}}/>)}</div><strong>{r.refs.filter(x=>x.offset!=null).length}/{r.refs.length}</strong></div>)}</div></div>)}
 <div className="overview-legend"><span><i style={{background:COLORS[1]}}/>{L('已映射','Mapped')}</span><span><i style={{background:'var(--line)'}}/>FF</span><span><i style={{background:COLORS[5]}}/>{L('未映射','Unmapped')}</span></div></Panel>}
 </div>;
}
