import {useState,useMemo,useRef,useEffect} from 'react';
import {analyze} from './core/load.js';
import {validSize} from './core/format.js';
import {tr,groupName,localize,fieldValue,pages} from './i18n/index.js';
import Fields from './components/Fields.jsx';
import HexView from './components/HexView.jsx';
import Compare from './components/Compare.jsx';
const pref=(key,fallback)=>{try{return localStorage.getItem(key)||fallback;}catch{return fallback;}};
const icons={'概览':'⌂','PCI / UEFI':'▤','BIT 数据表':'▦','BIOS 信息':'ℹ','板卡配置':'▣','时钟配置':'◷','显存配置':'▧','显示接口':'▭','初始化 / Falcon':'⌘','性能 / 功耗':'ϟ','性能档位':'▲','电压':'⚡','温控 / 风扇':'✲','功耗预算':'W','Falcon 微码':'⌬','未解码数据':'?','十六进制':'#','BIOS 对比':'⇄'};
const sections=[[null,['概览']],['resultGroup',pages.filter(p=>!['概览','十六进制','BIOS 对比'].includes(p))],['toolsGroup',['十六进制','BIOS 对比']]];
const optional=new Set(['性能档位','电压','温控 / 风扇','功耗预算','Falcon 微码']);
const kib=n=>(n/1024).toFixed(1)+' KiB';
const savePref=(k,v)=>{try{localStorage.setItem(k,v);}catch{}};
export default function App(){
 const [lang,setLang]=useState(()=>pref('vbios-lang',navigator.language.startsWith('zh')?'zh':'en')==='zh'?'zh':'en');
 const [theme,setTheme]=useState(()=>pref('vbios-theme',matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')==='dark'?'dark':'light');
 const [a,setA]=useState(null),[b,setB]=useState(null),[page,setPage]=useState('概览'),[token,setToken]=useState(null),[offset,setOffset]=useState(0),[selection,setSelection]=useState(null),[busy,setBusy]=useState({A:false,B:false}),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const refA=useRef(null),refB=useRef(null),mainRef=useRef(null),dragDepth=useRef(0),requests=useRef({A:null,B:null});
 const [dragging,setDragging]=useState(false);
 const t=k=>tr(lang,k);
 useEffect(()=>{document.documentElement.lang=lang==='zh'?'zh-CN':'en';savePref('vbios-lang',lang);},[lang]);
 useEffect(()=>{document.documentElement.dataset.theme=theme;savePref('vbios-theme',theme);},[theme]);
 useEffect(()=>()=>Object.values(requests.current).forEach(x=>x?.abort()),[]);
 useEffect(()=>{const listener=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='o'){e.preventDefault();refA.current?.click();}};window.addEventListener('keydown',listener);return()=>window.removeEventListener('keydown',listener);},[]);
 useEffect(()=>{mainRef.current?.scrollTo(0,0);},[page,token,revision]);
 const go=p=>{setPage(p);setToken(null);};
 const jump=(n,size=1)=>{if(!a||n<0||n>=a.bytes.length)return;setOffset(Math.floor(n/16)*16);setSelection([n,Math.max(1,Math.min(size,a.bytes.length-n))]);go('十六进制');};
 async function load(slot,file){
  if(!file)return;
  requests.current[slot]?.abort();const ctl=new AbortController();requests.current[slot]=ctl;
  setBusy(x=>({...x,[slot]:true}));setError('');
  try{
   const size=file.size;if(!validSize(size))throw Error(t('size'));
   const bytes=new Uint8Array(await file.arrayBuffer());if(ctl.signal.aborted)return;
   const name=file.name;
   const result=await analyze(bytes,name,ctl.signal);if(ctl.signal.aborted)return;
   if(slot==='A'){setA(result);setOffset(0);setSelection(null);go('概览');}else{setB(result);go('BIOS 对比');}
   setRevision(x=>x+1);
  }catch(e){if(!ctl.signal.aborted)setError(t('failed')+': '+e.message);}
  finally{if(requests.current[slot]===ctl)setBusy(x=>({...x,[slot]:false}));}
 }
 const onFiles=e=>{e.preventDefault();dragDepth.current=0;setDragging(false);const f=e.dataTransfer.files;if(f[0])load('A',f[0]);if(f[1])load('B',f[1]);};
 const fields=useMemo(()=>!a?[]:a.report.fields.filter(f=>token?f.key.startsWith(token+' v'):f.group===page),[a,page,token]);
 const counts=useMemo(()=>{const m=new Map();for(const f of a?.report.fields||[])m.set(f.group,(m.get(f.group)||0)+1);return m;},[a]);
 function exportJson(){if(!a)return;const url=URL.createObjectURL(new Blob([JSON.stringify({format:'VBIOS Explorer 4.0',A:a.report,B:b?.report??null},null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='vbios-report.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 const summary=useMemo(()=>{
  if(!a)return [];
  const F=a.report.fields,value=k=>F.find(f=>f.key===k)?.value,str=k=>F.find(f=>f.key.endsWith(' · '+k))?.value;
  return [['PCI ID',value('PCI ID')||t('notRecognized'),true],['VBIOS '+(lang==='zh'?'版本':'version'),value('VBIOS 版本')||t('notRecognized'),true],[t('product'),str('板卡产品名称'),false],[t('vendor'),str('板卡厂商名称'),false],[t('romSize'),kib(a.bytes.length),false],[t('romCount'),value('镜像数量')??'—',false],[t('bitTable'),value('BIT 版本')?'v'+value('BIT 版本')+' · '+t('checksum'):t('notRecognized'),false]];
 },[a,lang]);
 const sub=!a?t('intro'):page==='十六进制'?t('hexIntro'):page==='BIOS 对比'?t('compareIntro'):a.name;
 return <div className="app" onDragEnter={e=>{if(Array.from(e.dataTransfer.types).includes('Files')){e.preventDefault();dragDepth.current++;setDragging(true);}}} onDragOver={e=>e.preventDefault()} onDragLeave={()=>{dragDepth.current=Math.max(0,dragDepth.current-1);if(!dragDepth.current)setDragging(false);}} onDrop={onFiles}>
  <header>
   <div className="brand"><div className="logo">V</div><div><strong>VBIOS Explorer</strong><div className="sub">{lang==='zh'?'NVIDIA 固件语义解析器 · 只读':'NVIDIA firmware explorer · Read-only'}</div></div></div>
   <button className="primary" title="Ctrl+O" onClick={()=>refA.current?.click()}>＋ {t('open')}</button>
   <button onClick={()=>refB.current?.click()}>{t('compare')}</button>
   <div className="chips">{[['A',a],['B',b]].map(([slot,rom])=><div key={slot} className={'chip'+(rom?'':' none')} title={rom?.name||''}><b>{slot}</b><span>{rom?rom.name+' · '+kib(rom.bytes.length):t('none')}</span></div>)}</div>
   <div className="grow"/>
   <select aria-label="Language" value={lang} onChange={e=>setLang(e.target.value)}><option value="en">English</option><option value="zh">简体中文</option></select>
   <button className="ghost" onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{t(theme==='dark'?'light':'dark')}</button>
   <button disabled={!a} onClick={exportJson}>{t('export')}</button>
   <input hidden type="file" accept=".rom,.bin,.bios,.dat" ref={refA} onChange={e=>{load('A',e.target.files[0]);e.target.value='';}}/>
   <input hidden type="file" accept=".rom,.bin,.bios,.dat" ref={refB} onChange={e=>{load('B',e.target.files[0]);e.target.value='';}}/>
  </header>
  <div className="shell">
   <aside><nav aria-label={t('resultGroup')}>{sections.map(([label,items])=><div className="navgroup" key={label||'overview'}>{label&&<div className="label">{t(label)}</div>}{items.filter(p=>!a||!optional.has(p)||counts.get(p)||p===page).map(p=><button key={p} title={groupName(lang,p)} className={'nav'+(page===p?' active':'')} aria-current={page===p?'page':undefined} disabled={!a&&p!=='概览'} onClick={()=>{go(p);setRevision(r=>r+1);}}><span className="sym" aria-hidden="true">{icons[p]}</span><span className="navname">{groupName(lang,p)}</span>{p!=='概览'&&counts.get(p)>0&&<span className="num">{counts.get(p)}</span>}</button>)}</div>)}</nav><div className="sidefoot"><div className="st"><span className="dot"/>{t('readonly')}</div>{t('localNote')}</div></aside>
   <main ref={mainRef}><div className="wrap">
    <div className="topline"><div><h1>{a?groupName(lang,page):t('title')}</h1><p className="muted">{sub}</p></div><span className="tag">● {t('readOnlyMode')}</span></div>
    {(busy.A||busy.B)&&<p role="status" className="warning">{t('loading')} {busy.A?'A':''} {busy.B?'B':''}</p>}
    {error&&<p role="alert" className="warning">{error}</p>}
    {!a?<section className="empty"><div><div className="big">▧</div><h2>{t('empty')}</h2><p className="muted">{t('hint')}</p><div className="actions" style={{justifyContent:'center',marginTop:18}}><button className="primary" onClick={()=>refA.current?.click()}>{t('open')}</button></div></div></section>:page==='十六进制'?<HexView key={revision} rom={a} {...{lang,offset,setOffset,selection,setSelection}}/>:page==='BIOS 对比'?<Compare key={revision} {...{a,b,lang,jump}} openB={()=>refB.current?.click()}/>:<>
     {page==='概览'&&<><div className="cards">{summary.filter(([,v])=>v).map(([k,v,m])=><div className="card" key={k}><div className="k">{k}</div><div className={'metric'+(m?' m':'')}>{v}</div></div>)}</div>{a.report.warnings.length>0&&<div className="warnings">{a.report.warnings.slice(0,100).map((w,i)=><p className="warning" key={i}>⚠ {localize(lang,w)}</p>)}</div>}</>}
     <Fields key={page+'-'+(token??'')+'-'+revision} {...{fields,lang,jump,token}} section={page} allFields={a.report.fields} onToken={setToken}/>
    </>}
    {a&&<p className="foot">{t('footer')} {lang==='en'&&t('partial')}</p>}
   </div></main>
  </div>
  {dragging&&<div className="drop-overlay">{t('dropHint')}</div>}
 </div>;
}
