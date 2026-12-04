import {Fragment,useMemo,useState} from 'react';
import {hex} from '../core/format.js';
import {tr,localize,fieldValue} from '../i18n/index.js';
import {translateDescription} from '../i18n/descriptions.js';
const LIMIT=200;
const tokenNames={B:['BIOS information','BIOS 信息'],M:['Memory configuration','显存配置'],P:['Performance / power','性能 / 功耗'],I:['Initialization scripts','初始化脚本'],U:['Display control','显示控制'],d:['DisplayPort','DisplayPort'],p:['Falcon firmware','Falcon 固件'],S:['Strings','字符串'],C:['Clocks','时钟'],D:['Panel','面板'],L:['LVDS','LVDS'],T:['TMDS','TMDS'],V:['Virtual Strap','虚拟 Strap'],c:['32-bit pointers','32-bit 指针'],A:['DAC','DAC'],'2':['I2C','I2C'],N:['No operation','空操作'],x:['MXM configuration','MXM 模块配置'],u:['UEFI driver data','UEFI 驱动数据'],i:['Internal information','内部信息（部分识别）'],R:['Bridge firmware','桥接固件']};
const descriptions={P:['Pointers to P-State, memory clock, voltage and fan tables','性能 / 功耗：指向 P-State、显存频率、电压、风扇等子表的指针集合'],M:['Strap mapping, memory information and initialization scripts','显存配置：Strap 映射、显存信息与初始化脚本'],C:['Clock and PLL tables','时钟与 PLL 相关表'],I:['Initialization scripts and Devinit area','设备初始化脚本与 Devinit 区域'],S:['Vendor, product, version and readable strings','字符串：厂商、产品名、版本等可读文本'],B:['BIOS version and build information','BIOS 版本与构建信息'],U:['Display control flags','显示控制标志位'],x:['MXM module configuration','MXM 模块配置'],p:['Falcon firmware directory','Falcon 微码目录'],V:['Virtual Strap','虚拟 Strap']};
const name=(lang,id)=>tokenNames[id]?.[lang==='zh'?1:0]??tr(lang,'unknownToken');
const matchToken=f=>f.key.match(/^(\S+) v(\d+) · (.+)$/);
const unresolved=f=>/未解码区|剩余原始区/.test(f.key)||/未覆盖|未支持|不支持或损坏|未展开/.test(f.value);
const badPointer=f=>/超出文件/.test(f.note||'');
const decoded=f=>!unresolved(f)&&f.value!=='NULL'&&!badPointer(f)&&(f.target==null||!/^0x[0-9a-f]+$/i.test(f.value));
export default function Fields({fields,allFields,lang,jump,onToken,section,token}){
 const t=k=>tr(lang,k),[query,setQuery]=useState(''),[mode,setMode]=useState('decoded'),[page,setPage]=useState(0),[open,setOpen]=useState(()=>new Set());
 // Use the original report row identity, not its filtered array index. Language changes must never expand a different field.
 const rowIds=useMemo(()=>new Map(allFields.map((field,index)=>[field,index])),[allFields]);
 // Match v3: search, filter and pagination intentionally collapse details.
 const reset=()=>{setPage(0);setOpen(new Set());};
 const changePage=p=>{setPage(p);setOpen(new Set());};
 const list=useMemo(()=>{const q=query.trim().toLowerCase();return fields.filter(f=>{
  if(mode==='decoded'&&!(section==='BIT 数据表'&&!token)&&section!=='概览'&&!decoded(f))return false;
  if(mode==='valid'&&f.value==='NULL')return false;
  if(mode==='unknown'&&!unresolved(f))return false;
  return !q||[f.key,f.value,f.note,f.raw,f.source,translateDescription(lang,f.note),translateDescription(lang,f.source),localize(lang,f.key),fieldValue(lang,f),f.offset==null?'':hex(f.offset,6)].join(' ').toLowerCase().includes(q);
 });},[fields,query,mode,lang,section,token]);
 const stats=useMemo(()=>{const result=new Map();for(const f of allFields){const m=matchToken(f);if(!m)continue;const key=m[1]+' v'+m[2];let s=result.get(key);if(!s){s={ok:0,bad:0,nul:0};result.set(key,s);}if(f.target!=null)s.ok++;else if(badPointer(f))s.bad++;else if(f.value==='NULL')s.nul++;}return result;},[allFields]);
 const p=Math.min(page,Math.max(0,Math.ceil(list.length/LIMIT)-1));
 let last='';
 return <section className="box">
  <div className="bhead"><h2>{t(token?'tokenFields':'fieldsTitle')}</h2><div className="grow"/>
   {token&&<span className="fchip">Token {token} · {name(lang,token)} <button title={t('clear')} onClick={()=>onToken(null)}>✕</button></span>}
   <input className="search" aria-label={t('search')} placeholder={t('search')} value={query} onChange={e=>{setQuery(e.target.value);reset();}}/>
   <div className="seg" role="group" aria-label={t('all')}>{['decoded','all','valid','unknown'].map(k=><button key={k} className={mode===k?'on':''} aria-pressed={mode===k} onClick={()=>{setMode(k);reset();}}>{t(k)}</button>)}</div>
  </div>
  <div className="scroll"><table className="field-table"><colgroup>{['31%','30%','96px',''].map((w,i)=><col key={i} style={w?{width:w}:undefined}/>)}</colgroup><thead><tr>{['field','value','offset','note'].map(k=><th key={k} scope="col" data-column={k}>{t(k)}</th>)}</tr></thead>
   <tbody>{list.slice(p*LIMIT,(p+1)*LIMIT).map((f,i)=>{
    const k=rowIds.get(f),m=matchToken(f),tk=m&&(section!=='BIT 数据表'||token)?m[1]+' v'+m[2]:'',show=tk&&tk!==last;last=tk;
    const s=stats.get(tk),n=s?s.ok+s.bad+s.nul:0;
    return <Fragment key={k}>{show&&<tr className="sub"><td colSpan={4}>Token <code>{tk}</code> · {name(lang,m[1])}{n>0&&<><span className="stat">{t('pointerCount')} {n}：{t('pointerValid')} {s.ok} · {t('pointerBad')} {s.bad} · {t('pointerNull')} {s.nul}</span>{s.bad>s.ok&&<span className="bw">⚠ {t('pointerWarn')}</span>}</>}{descriptions[m[1]]&&<span className="desc">{descriptions[m[1]][lang==='zh'?1:0]}</span>}</td></tr>}
     <FieldRow {...{f,lang,jump,onToken}} title={tk?m[3]:f.key} expanded={open.has(k)} toggle={()=>setOpen(prev=>{const next=new Set(prev);if(next.has(k))next.delete(k);else next.add(k);return next;})}/>
    </Fragment>;
   })}</tbody></table>{!list.length&&<p className="empty-small">{t('noDecoded')}</p>}</div>
  <div className="pager actions"><button disabled={!p} onClick={()=>changePage(p-1)}>← {t('prev')}</button><button disabled={(p+1)*LIMIT>=list.length} onClick={()=>changePage(p+1)}>{t('next')} →</button><span className="muted">{list.length?t('rows')+' '+(p*LIMIT+1)+'–'+Math.min((p+1)*LIMIT,list.length)+' / '+list.length:'0'} · {t('clickRow')}</span></div>
 </section>;
}
function Offset({offset,size,jump}){return offset==null?<span className="muted">—</span>:<button className="off" onClick={e=>{e.stopPropagation();jump(offset,size);}}>{hex(offset,6)}</button>;}
function FieldRow({f,lang,jump,onToken,title,expanded,toggle}){
 const t=k=>tr(lang,k),token=f.group==='BIT 数据表'&&f.target!=null&&f.key.match(/^(.) · /),bad=badPointer(f);
 return <><tr className={'frow'+(expanded?' open':'')} onClick={toggle} tabIndex={0} aria-expanded={expanded} onKeyDown={e=>{if(e.target===e.currentTarget&&(e.key==='Enter'||e.key===' ')){e.preventDefault();toggle();}}}>
  <td>{localize(lang,title)}</td><td><span className={'val'+(f.value==='NULL'?' null':bad?' bad':'')}>{f.value==='NULL'?t('nullValue'):fieldValue(lang,f)}</span>{f.target!=null?<span className="tgt">→ {hex(f.target,6)} ({t('pointerInFile')})</span>:bad?<span className="tgt bad">⚠ {t('invalidPointer')}</span>:null}</td><td><Offset offset={f.offset} size={f.size} jump={jump}/></td><td className="note">{translateDescription(lang,f.note)||'—'}</td></tr>
  {expanded&&<tr className="detail"><td colSpan={4}><dl className="dgrid"><dt>{t('raw')}</dt><dd><code>{f.raw||'—'}</code></dd><dt>{t('offsetSize')}</dt><dd>{f.offset==null?'—':hex(f.offset,6)+' · '+f.size+' B'}</dd>{f.target!=null&&<><dt>{t('target')}</dt><dd><Offset offset={f.target} jump={jump}/></dd></>}<dt>{t('note')}</dt><dd>{translateDescription(lang,f.note)||'—'}</dd><dt>{t('source')}</dt><dd>{translateDescription(lang,f.source)||'—'}</dd>{token&&<><dt>{t('tokenFields')}</dt><dd><button onClick={()=>onToken(token[1])}>{t('tokens')}</button></dd></>}</dl></td></tr>}
 </>;
}
