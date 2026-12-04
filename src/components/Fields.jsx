import {useMemo,useState,useRef,useEffect,Fragment} from 'react';
import {hex} from '../core/format.js';
import {tr,localize,fieldValue} from '../i18n/index.js';
import {translateDescription} from '../i18n/descriptions.js';
import {groupTables,groupRecords,tokenParts,isUnknown,isNull,isDecoded} from '../core/grouping.js';
import Modal from './Modal.jsx';
import Toolbar from './Toolbar.jsx';
const LIMIT=80;
const match=(f,q,lang)=>!q||[f.key,f.value,f.note,f.source,f.raw,localize(lang,f.key),fieldValue(lang,f),translateDescription(lang,f.note),f.offset==null?'':hex(f.offset,6),f.target==null?'':hex(f.target,6)].join(' ').toLowerCase().includes(q);
const modes=['all','decoded','valid','unknown'];
const passes=(f,mode)=>mode==='all'||mode==='decoded'&&isDecoded(f)||mode==='valid'&&!isNull(f)||mode==='unknown'&&isUnknown(f);
const caption=(lang,g)=>localize(lang,g.title);
const recordName=(lang,id)=>id==='Header'?tr(lang,'tableHeader'):localize(lang,id);
function Offset({offset,size,jump}){return offset==null?<span className="muted">—</span>:<button className="off" onClick={e=>{e.stopPropagation();jump(offset,size);}}>{hex(offset,6)}</button>;}
function Row({item,lang,jump}){
 const {field:f,leaf}=item,t=k=>tr(lang,k),[open,setOpen]=useState(false);
 return <><tr className={'frow'+(open?' open':'')} tabIndex={0} aria-expanded={open} onClick={()=>setOpen(v=>!v)} onKeyDown={e=>{if(e.target===e.currentTarget&&(e.key==='Enter'||e.key===' ')){e.preventDefault();setOpen(v=>!v);}}}>
 <td>{localize(lang,leaf)}</td><td><span className={'val'+(isNull(f)?' null':'')}>{isNull(f)?t('nullValue'):fieldValue(lang,f)}</span>{f.target!=null&&<span className="tgt">→ {hex(f.target,6)}</span>}</td><td><Offset offset={f.offset} size={f.size} jump={jump}/></td><td className="note">{translateDescription(lang,f.note)||'—'}</td></tr>
 {open&&<tr className="detail"><td colSpan={4}><dl className="dgrid"><dt>{t('raw')}</dt><dd><code>{f.raw||'—'}</code></dd><dt>{t('offsetSize')}</dt><dd>{f.offset==null?'—':hex(f.offset,6)+' · '+f.size+' B'}</dd>{f.target!=null&&<><dt>{t('target')}</dt><dd><Offset offset={f.target} jump={jump}/></dd></>}<dt>{t('source')}</dt><dd>{translateDescription(lang,f.source)||'—'}</dd></dl></td></tr>}</>;
}
function Details({groups,initial,lang,jump,close,theme,setTheme,setLang,query:initialQuery}){
 const t=k=>tr(lang,k),[id,setId]=useState(initial),[query,setQuery]=useState(initialQuery||''),[record,setRecord]=useState(''),[page,setPage]=useState(0);
 const g=groups.find(x=>x.id===id)??groups[0];
 const records=useMemo(()=>groupRecords(g.items),[g]);
 const matched=useMemo(()=>records.map(r=>({...r,items:r.items.filter(x=>match(x.field,query.trim().toLowerCase(),lang))})).filter(r=>r.items.length),[records,query,lang]);
 const selected=matched.find(r=>r.id===record)??matched[0],items=selected?.items??[],p=Math.min(page,Math.max(0,Math.ceil(items.length/LIMIT)-1));
 const scroll=useRef(null);useEffect(()=>{scroll.current?.scrollTo(0,0);},[id,selected?.id,p,query]);
 const go=(o,s)=>{close();jump(o,s);};
 return <Modal title={caption(lang,g)} close={close} tools={<Toolbar {...{lang,setLang,theme,setTheme}} canExport={false}/>}>
 <div className="modal-controls">
 {groups.length>1&&<label>{t('tableName')}<select aria-label={t('tableName')} value={g.id} onChange={e=>{setId(e.target.value);setRecord('');setPage(0);}}>{groups.map(x=><option key={x.id} value={x.id}>{caption(lang,x)} · {x.items.length}</option>)}</select></label>}
 <label>{t('recordName')}<select aria-label={t('recordName')} value={selected?.id??''} onChange={e=>{setRecord(e.target.value);setPage(0);}}>{matched.map(r=><option key={r.id} value={r.id}>{recordName(lang,r.id)} · {r.items.length}</option>)}</select></label>
 <input className="modal-search" aria-label={t('search')} placeholder={t('search')} value={query} onChange={e=>{setQuery(e.target.value);setRecord('');setPage(0);}}/>
 <span className="muted">{g.token} · {g.items.length} {t('fieldCount')} · {records.length} {t('recordCount')}</span>
 {g.offset!=null&&<Offset offset={g.offset} jump={go}/>}
 </div>
 <div className="modal-scroll" ref={scroll}><table className="field-table"><colgroup>{['31%','29%','108px',''].map((w,i)=><col key={i} style={w?{width:w}:undefined}/>)}</colgroup><thead><tr>{['field','value','offset','note'].map(k=><th key={k} scope="col" data-column={k}>{t(k)}</th>)}</tr></thead><tbody>{items.slice(p*LIMIT,(p+1)*LIMIT).map((item,i)=><Row key={g.id+'|'+selected.id+'|'+p+'|'+i+'|'+query} {...{item,lang}} jump={go}/>)}</tbody></table>{!items.length&&<p className="empty-small">{t('noResults')}</p>}</div>
 <div className="modal-foot pager actions"><button disabled={!p} onClick={()=>setPage(p-1)}>{t('prev')}</button><button disabled={(p+1)*LIMIT>=items.length} onClick={()=>setPage(p+1)}>{t('next')}</button><span className="muted">{items.length?p*LIMIT+1:0}–{Math.min((p+1)*LIMIT,items.length)} / {items.length}</span><div className="grow"/><button onClick={close}>{t('close')}</button></div>
 </Modal>;
}
export default function Fields({fields,allFields,lang,jump,section,theme,setTheme,setLang}){
 const t=k=>tr(lang,k),[query,setQuery]=useState(''),[mode,setMode]=useState('valid'),[active,setActive]=useState(null);
 const groups=useMemo(()=>{
  if(section==='BIT 数据表')return fields.map((f,i)=>{const id=f.key.match(/^(\S) · /)?.[1],children=id?allFields.filter(x=>tokenParts(x)?.[1]===id):[],g={id:'bit-'+i,title:f.key,token:'',items:[{field:f,record:'Header',leaf:f.key}],offset:f.target??f.offset,pointer:f};return {...g,children:groupTables(children)};});
  return groupTables(fields);
 },[fields,allFields,section]);
 const filtered=useMemo(()=>groups.filter(g=>[...g.items,...(g.children??[]).flatMap(x=>x.items)].some(x=>passes(x.field,mode)&&match(x.field,query.trim().toLowerCase(),lang))),[groups,mode,query,lang]);
 const open=g=>{const detail=[g,...(g.children??[])];setActive({groups:detail,initial:g.id,query:query.trim()});};
 return <section className="box"><div className="bhead"><h2>{t('tableDirectory')} · {filtered.length}</h2><div className="grow"/><input className="search" aria-label={t('search')} placeholder={t('search')} value={query} onChange={e=>setQuery(e.target.value)}/><div className="seg">{modes.map(k=><button key={k} className={mode===k?'on':''} aria-pressed={mode===k} onClick={()=>setMode(k)}>{t(k)}</button>)}</div></div>
 <div className="scroll"><table className="table-directory"><colgroup><col style={{width:'36%'}}/><col style={{width:'20%'}}/><col style={{width:'120px'}}/><col/></colgroup><thead><tr>{['tableName','tableSummary','offset','fieldCount'].map(k=><th key={k} scope="col">{t(k)}</th>)}</tr></thead><tbody>{filtered.map(g=>{
  const count=g.items.length+(g.children??[]).reduce((n,x)=>n+x.items.length,0),version=g.items.find(x=>/Table version|表版本| · 版本$/.test(x.field.key))?.field.value,summary=version??(g.pointer?fieldValue(lang,g.pointer):g.items.length===1?fieldValue(lang,g.items[0].field):g.token||'—');
  return <tr key={g.id} className="table-row" tabIndex={0} onClick={()=>open(g)} onKeyDown={e=>{if(e.target===e.currentTarget&&(e.key==='Enter'||e.key===' ')){e.preventDefault();open(g);}}}><td><button className="table-name" onClick={e=>{e.stopPropagation();open(g);}}>{caption(lang,g)}<span aria-hidden="true"> ↗</span></button></td><td className="val">{summary}</td><td><Offset offset={g.offset} jump={jump}/></td><td>{count.toLocaleString()} <span className="muted">{t('fieldCount')}</span></td></tr>;
 })}</tbody></table>{!filtered.length&&<p className="empty-small">{t('noResults')}</p>}</div>
 {active&&<Details key={active.initial} {...active} {...{lang,jump,theme,setTheme,setLang}} close={()=>setActive(null)}/>}
 </section>;
}
