import {useState,useMemo,useRef,useEffect} from 'react';
import {analyze} from './core/load.js';
import {validSize} from './core/format.js';
import {tr,groupName,localize,fieldValue,pages} from './i18n/index.js';
import Fields from './components/Fields.jsx';
import OverviewDashboard from './components/OverviewDashboard.jsx';
import {overviewSummary,SLOT_COLORS} from './core/multi-overview.js';
import {groupTables} from './core/grouping.js';
import Toolbar from './components/Toolbar.jsx';
import HexView from './components/HexView.jsx';
import Compare from './components/Compare.jsx';
const pref=(key,fallback)=>{try{return localStorage.getItem(key)||fallback;}catch{return fallback;}};
const sections=[[null,['概览']],['resultGroup',pages.filter(p=>!['概览','十六进制','BIOS 对比'].includes(p))],['toolsGroup',['十六进制','BIOS 对比']]];
const optional=new Set(['性能档位','电压','温控 / 风扇','功耗预算','Falcon 微码']);
const kib=n=>(n/1024).toFixed(1)+' KiB';
const savePref=(k,v)=>{try{localStorage.setItem(k,v);}catch{}};
export default function App(){
 const [lang,setLang]=useState(()=>pref('vbios-lang',navigator.language.startsWith('zh')?'zh':'en')==='zh'?'zh':'en');
 const [theme,setTheme]=useState(()=>pref('vbios-theme',matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')==='dark'?'dark':'light');
 const [a,setA]=useState(null),[b,setB]=useState(null),[c,setC]=useState(null),[selected,setSelected]=useState('A'),[pair,setPair]=useState('B'),[page,setPage]=useState('概览'),[token,setToken]=useState(null),[offset,setOffset]=useState(0),[selection,setSelection]=useState(null),[busy,setBusy]=useState({A:false,B:false,C:false}),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const refA=useRef(null),refB=useRef(null),refC=useRef(null),mainRef=useRef(null),dragDepth=useRef(0),requests=useRef({A:null,B:null,C:null});
 const [dragging,setDragging]=useState(false);
 const t=k=>tr(lang,k);
 const roms=useMemo(()=>({A:a,B:b,C:c}),[a,b,c]);
 const loaded=Object.entries(roms).filter(([,rom])=>rom);
 const current=roms[selected]??a;
 const compareSlot=roms[pair]?pair:b?'B':c?'C':pair;
 const switchROM=slot=>{setSelected(slot);setOffset(0);setSelection(null);setToken(null);setRevision(x=>x+1);};
 useEffect(()=>{document.documentElement.lang=lang==='zh'?'zh-CN':'en';savePref('vbios-lang',lang);},[lang]);
 useEffect(()=>{document.documentElement.dataset.theme=theme;savePref('vbios-theme',theme);},[theme]);
 useEffect(()=>()=>Object.values(requests.current).forEach(x=>x?.abort()),[]);
 useEffect(()=>{const listener=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='o'){e.preventDefault();refA.current?.click();}};window.addEventListener('keydown',listener);return()=>window.removeEventListener('keydown',listener);},[]);
 useEffect(()=>{mainRef.current?.scrollTo(0,0);},[page,token,revision]);
 const go=p=>{setPage(p);setToken(null);};
 const jump=(n,size=1,slot=selected)=>{const rom=roms[slot]??a;if(!rom||!Number.isSafeInteger(n)||n<0||n>=rom.bytes.length)return;setSelected(slot);setOffset(Math.floor(n/16)*16);setSelection([n,Math.max(1,Math.min(size,rom.bytes.length-n))]);go('十六进制');setRevision(x=>x+1);};
 async function load(slot,file){
  if(!file)return;
  requests.current[slot]?.abort();const ctl=new AbortController();requests.current[slot]=ctl;
  setBusy(x=>({...x,[slot]:true}));setError('');
  try{
   const size=file.size;if(!validSize(size))throw Error(t('size'));
   const bytes=new Uint8Array(await file.arrayBuffer());if(ctl.signal.aborted)return;
   const name=file.name;
   const result=await analyze(bytes,name,ctl.signal);if(ctl.signal.aborted)return;
   if(slot==='A'){setA(result);setSelected('A');}else if(slot==='B'){setB(result);setPair('B');}else{setC(result);setPair('C');}
   setOffset(0);setSelection(null);go('概览');
   setRevision(x=>x+1);
  }catch(e){if(!ctl.signal.aborted)setError(t('failed')+': '+e.message);}
  finally{if(requests.current[slot]===ctl)setBusy(x=>({...x,[slot]:false}));}
 }
 const onFiles=e=>{e.preventDefault();dragDepth.current=0;setDragging(false);const f=e.dataTransfer.files;if(f.length===1&&a){const slot=!b?'B':!c?'C':selected;load(slot,f[0]);}else{['A','B','C'].forEach((slot,i)=>{if(f[i])load(slot,f[i]);});}};
 const fields=useMemo(()=>!current?[]:current.report.fields.filter(f=>token?f.key.startsWith(token+' v'):(page==='性能 / 功耗'?f.key.startsWith('P v'):f.group===page)),[current,page,token]);
 const counts=useMemo(()=>{const m=new Map(),groups=new Map();for(const f of current?.report.fields||[]){if(!groups.has(f.group))groups.set(f.group,[]);groups.get(f.group).push(f);}for(const [g,fs] of groups)m.set(g,g==='BIT 数据表'?fs.length:groupTables(g==='性能 / 功耗'?current.report.fields.filter(f=>f.key.startsWith('P v')):fs).length);return m;},[current]);
 function exportJson(){if(!a)return;const url=URL.createObjectURL(new Blob([JSON.stringify({format:'VBIOS Explorer 4.0',A:a.report,B:b?.report??null,C:c?.report??null},null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='vbios-report.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 const summary=useMemo(()=>Object.entries(roms).filter(([,rom])=>rom).map(([slot,rom])=>({slot,values:overviewSummary(rom)})),[roms]);
 const summaryLabels=['VBIOS '+(lang==='zh'?'版本':'version'),t('product'),t('vendor'),t('romSize')];
 const sub=!a?t('intro'):page==='十六进制'?t('hexIntro'):page==='BIOS 对比'?t('compareIntro'):page==='概览'?(loaded.length>1?'ROM A / '+loaded.filter(([s])=>s!=='A').map(([s])=>s).join(' / '):a.name):current.name;
 return <div className="app" data-language={lang} onDragEnter={e=>{if(Array.from(e.dataTransfer.types).includes('Files')){e.preventDefault();dragDepth.current++;setDragging(true);}}} onDragOver={e=>e.preventDefault()} onDragLeave={()=>{dragDepth.current=Math.max(0,dragDepth.current-1);if(!dragDepth.current)setDragging(false);}} onDrop={onFiles}>
  <header>
   <div className="brand"><div className="logo">V</div><strong>VBIOS Explorer</strong></div>
   <div className="rom-center">
    <select className="rom-dropdown" aria-label={page==='概览'||!a?(lang==='zh'?'ROM 文件管理':'ROM file management'):page==='BIOS 对比'?t('compareTarget'):t('currentROM')}
     value={!a||page==='概览'||page==='BIOS 对比'&&!roms[compareSlot]?'overview':page==='BIOS 对比'?compareSlot:selected}
     onChange={e=>{
      const v=e.target.value;
      if(v.startsWith('import-')){({A:refA,B:refB,C:refC})[v.slice(7)]?.current?.click();return;}
      if(v==='overview')return;
      if(page==='BIOS 对比'){setPair(v);setRevision(x=>x+1);}else switchROM(v);
     }}>
     {(!a||page==='概览'||page==='BIOS 对比'&&!roms[compareSlot])&&<option value="overview" disabled>{!a?t('open')+' A':page==='BIOS 对比'?(lang==='zh'?'请选择对照 ROM':'Choose reference ROM'):(lang==='zh'?'概览对照':'Overview comparison')+' · '+loaded.map(([s])=>s).join(' / ')}</option>}
     {a&&page!=='概览'&&<optgroup label={page==='BIOS 对比'?t('compareTarget'):t('currentROM')}>{loaded.filter(([s])=>page!=='BIOS 对比'||s!=='A').map(([s,rom])=><option key={s} value={s}>{page==='BIOS 对比'?'A ↔ '+s:'ROM '+s} · {rom.name}</option>)}</optgroup>}
     <optgroup label={lang==='zh'?'导入 / 更换文件':'Import / replace files'}>
      {['A','B','C'].map(s=><option key={s} value={'import-'+s} disabled={s!=='A'&&!a}>{roms[s]?(s==='A'?(lang==='zh'?'更换基准 A':'Replace ROM A'):t(s==='B'?'replaceB':'replaceC'))+' · '+roms[s].name:s==='A'?t('open')+' A':t(s==='B'?'importB':'importC')}</option>)}
     </optgroup>
    </select>
   </div>
   <Toolbar {...{lang,setLang,theme,setTheme}} canExport={Boolean(a)} onExport={exportJson}/>
   <input hidden type="file" accept=".rom,.bin,.bios,.dat" ref={refA} onChange={e=>{load('A',e.target.files[0]);e.target.value='';}}/>
   <input hidden type="file" accept=".rom,.bin,.bios,.dat" ref={refB} onChange={e=>{load('B',e.target.files[0]);e.target.value='';}}/>
   <input hidden type="file" accept=".rom,.bin,.bios,.dat" ref={refC} onChange={e=>{load('C',e.target.files[0]);e.target.value='';}}/>
  </header>
  <div className="shell">
   <aside><nav aria-label={t('resultGroup')}>{sections.map(([label,items])=><div className="navgroup" key={label||'overview'}>{label&&<div className="label">{t(label)}</div>}{items.filter(p=>!a||!optional.has(p)||counts.get(p)||p===page).map(p=><button key={p} title={groupName(lang,p)} className={'nav'+(page===p?' active':'')} aria-current={page===p?'page':undefined} disabled={!a&&p!=='概览'} onClick={()=>{go(p);setRevision(r=>r+1);}}><span className="navname">{groupName(lang,p)}</span>{p!=='概览'&&counts.get(p)>0&&<span className="num">{counts.get(p)}</span>}</button>)}</div>)}</nav></aside>
   <main ref={mainRef}><div className="wrap">
    <div className="topline"><div><h1>{a?groupName(lang,page):t('title')}</h1><p className="muted">{sub}</p></div></div>
    {(busy.A||busy.B||busy.C)&&<p role="status" className="warning">{t('loading')} {busy.A?'A':''} {busy.B?'B':''} {busy.C?'C':''}</p>}
    {error&&<p role="alert" className="warning">{error}</p>}
    {!a?<section className="empty"><div><div className="big">▧</div><h2>{t('empty')}</h2><p className="muted">{t('hint')}</p></div></section>:page==='十六进制'?<HexView key={revision} rom={current} {...{lang,offset,setOffset,selection,setSelection}}/>:page==='BIOS 对比'?<Compare key={revision+'-'+compareSlot} a={a} b={roms[compareSlot]} labelB={compareSlot} lang={lang} jump={(n,s)=>jump(n,s,'A')} openB={()=> (compareSlot==='C'?refC:refB).current?.click()}/>:<>
     {page==='概览'?<><div className="cards overview-cards">{summaryLabels.map((k,i)=><div className="card" key={k}><div className="k">{k}</div>{summary.map(s=><div className={'metric'+(i===0?' m':'')} key={s.slot} title={String(s.values[i]??'—')}>{summary.length>1&&<span className="summary-slot" style={{color:SLOT_COLORS[s.slot]}}>{s.slot}</span>}{s.values[i]??'—'}</div>)}</div>)}</div><OverviewDashboard roms={roms} lang={lang}/></>:<Fields key={page+'-'+selected+'-'+(token??'')+'-'+revision} {...{fields,lang,jump,token}} section={page} allFields={current.report.fields}/>}
    </>}
   </div></main>
  </div>
  {dragging&&<div className="drop-overlay">{t('dropHint')}</div>}
 </div>;
}
