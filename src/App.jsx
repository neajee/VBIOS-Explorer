import {useState,useMemo,useRef,useEffect} from 'react';
import {analyze} from './core/load.js';
import {demoROM} from './core/demo.js';
import {validSize} from './core/format.js';
import {tr,groupName,localize,fieldValue,pages} from './i18n/index.js';
import Fields from './components/Fields.jsx';
import HexView from './components/HexView.jsx';
import Compare from './components/Compare.jsx';
const pref=(key,fallback)=>{try{return localStorage.getItem(key)||fallback;}catch{return fallback;}};
const savePref=(k,v)=>{try{localStorage.setItem(k,v);}catch{}};
export default function App(){
 const [lang,setLang]=useState(()=>pref('vbios-lang',navigator.language.startsWith('zh')?'zh':'en')==='zh'?'zh':'en');
 const [theme,setTheme]=useState(()=>pref('vbios-theme',matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')==='dark'?'dark':'light');
 const [a,setA]=useState(null),[b,setB]=useState(null),[page,setPage]=useState('概览'),[token,setToken]=useState(null),[offset,setOffset]=useState(0),[selection,setSelection]=useState(null),[busy,setBusy]=useState({A:false,B:false}),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const refA=useRef(null),refB=useRef(null),requests=useRef({A:null,B:null});
 const t=k=>tr(lang,k);
 useEffect(()=>{document.documentElement.lang=lang==='zh'?'zh-CN':'en';savePref('vbios-lang',lang);},[lang]);
 useEffect(()=>{document.documentElement.dataset.theme=theme;savePref('vbios-theme',theme);},[theme]);
 useEffect(()=>()=>Object.values(requests.current).forEach(x=>x?.abort()),[]);
 useEffect(()=>{const listener=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='o'){e.preventDefault();refA.current?.click();}};window.addEventListener('keydown',listener);return()=>window.removeEventListener('keydown',listener);},[]);
 const go=p=>{setPage(p);setToken(null);};
 const jump=(n,size=1)=>{if(!a||n<0||n>=a.bytes.length)return;setOffset(Math.floor(n/16)*16);setSelection([n,Math.max(1,Math.min(size,a.bytes.length-n))]);go('十六进制');};
 async function load(slot,file,demo=false){
  if(!file)return;
  requests.current[slot]?.abort();const ctl=new AbortController();requests.current[slot]=ctl;
  setBusy(x=>({...x,[slot]:true}));setError('');
  try{
   const size=demo?file.length:file.size;if(!validSize(size))throw Error(t('size'));
   const bytes=demo?file:new Uint8Array(await file.arrayBuffer());if(ctl.signal.aborted)return;
   const name=demo?'Demo '+slot:file.name;
   const result=await analyze(bytes,name,ctl.signal);if(ctl.signal.aborted)return;
   result.demo=demo;
   if(slot==='A'){setA(result);setOffset(0);setSelection(null);go('概览');}else{setB(result);go('BIOS 对比');}
   setRevision(x=>x+1);
  }catch(e){if(!ctl.signal.aborted)setError(t('failed')+': '+e.message);}
  finally{if(requests.current[slot]===ctl)setBusy(x=>({...x,[slot]:false}));}
 }
 const onFiles=e=>{e.preventDefault();const f=e.dataTransfer.files;if(f[0])load('A',f[0]);if(f[1])load('B',f[1]);};
 const demo=async()=>{await load('A',demoROM(),true);await load('B',demoROM(1),true);};
 const fields=useMemo(()=>!a?[]:a.report.fields.filter(f=>token?f.key.startsWith(token+' v'):f.group===page),[a,page,token]);
 const counts=useMemo(()=>{const m=new Map();for(const f of a?.report.fields||[])m.set(f.group,(m.get(f.group)||0)+1);return m;},[a]);
 function exportJson(){if(!a)return;const url=URL.createObjectURL(new Blob([JSON.stringify({format:'VBIOS Explorer 4.0',A:a.report,B:b?.report??null},null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='vbios-report.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <div className="app" onDragOver={e=>e.preventDefault()} onDrop={onFiles}><header><div className="brand"><span className="logo">V</span><div><b>VBIOS Explorer</b><small>{t('readonly')}</small></div></div><button className="primary" onClick={()=>refA.current.click()}>{t('open')}</button><button onClick={()=>refB.current.click()}>{t('compare')}</button><button onClick={demo}>{t('demo')}</button><div className="grow"/><select aria-label="Language" value={lang} onChange={e=>setLang(e.target.value)}><option value="en">English</option><option value="zh">简体中文</option></select><button onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{t(theme==='dark'?'light':'dark')}</button><button disabled={!a} onClick={exportJson}>{t('export')}</button><input hidden type="file" accept=".rom,.bin,.bios,.dat" ref={refA} onChange={e=>{load('A',e.target.files[0]);e.target.value='';}}/><input hidden type="file" accept=".rom,.bin,.bios,.dat" ref={refB} onChange={e=>{load('B',e.target.files[0]);e.target.value='';}}/></header><div className="shell"><aside><div className="files"><span>A · {a?.name||t('none')}</span><span>B · {b?.name||t('none')}</span></div>{pages.map(p=><button key={p} className={'nav '+(page===p?'active':'')} disabled={!a&&p!=='概览'} onClick={()=>go(p)}><span>{groupName(lang,p)}</span>{counts.get(p)>0&&<small>{counts.get(p)}</small>}</button>)}<small className="muted sidebar-note">{t('readonly')}</small></aside><main><div className="heading"><h1>{a?groupName(lang,page):t('title')}</h1><span className="muted">{a?.name}</span></div>{(busy.A||busy.B)&&<p role="status" className="warning">{t('loading')} {busy.A?'A':''} {busy.B?'B':''}</p>}{error&&<p role="alert" className="warning">{error}</p>}{(a?.demo||b?.demo)&&<p className="warning">{t('synthetic')}</p>}{!a?<section className="empty"><span className="empty-icon">▧</span><h2>{t('empty')}</h2><p>{t('hint')}</p><button className="primary" onClick={()=>refA.current.click()}>{t('open')}</button></section>:page==='十六进制'?<HexView key={revision} rom={a} {...{lang,offset,setOffset,selection,setSelection}}/>:page==='BIOS 对比'?<Compare key={revision} {...{a,b,lang,jump}}/>:<>{page==='概览'&&<><div className="metrics">{a.report.fields.filter(f=>f.group==='概览'&&['PCI ID','VBIOS 版本','文件大小','镜像数量','BIT 版本'].includes(f.key)).map((f,i)=><div className="metric" key={i}><small>{localize(lang,f.key)}</small><strong>{fieldValue(lang,f)}</strong></div>)}</div>{a.report.warnings.slice(0,100).map((w,i)=><p className="warning" key={i}>{localize(lang,w)}</p>)}</>}{token&&<div className="toolbar"><b>BIT {token}</b><button onClick={()=>setToken(null)}>{t('clear')}</button></div>}<Fields key={page+'-'+(token??'')+'-'+revision} {...{fields,lang,jump}} onToken={setToken}/></>}<footer>{t('disclaimer')} {lang==='en'&&t('partial')}</footer></main></div></div>;
}
