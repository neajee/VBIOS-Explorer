import {tr} from '../i18n/index.js';
// All icons are inline SVG: no image files, icon fonts or network access.
function Glyph({name}){
 const paths={
  download:<><path d="M12 3v12m-4-4 4 4 4-4"/><path d="M4 16v4h16v-4"/></>,
  sun:<><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/></>,
  moon:<path d="M20.9 13.35A9 9 0 0 1 10.65 3.1a9 9 0 1 0 10.25 10.25Z"/>,
  globe:<><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18m0-18a14 14 0 0 0 0 18"/></>
 };
 return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
export default function Toolbar({lang,setLang,theme,setTheme,canExport,onExport}){
 const t=k=>tr(lang,k),langLabel=lang==='zh'?'切换到 English':'Switch to 简体中文',themeLabel=t(theme==='dark'?'light':'dark');
 return <div className="compact-tools" role="group" aria-label={t('toolbar')}>
  {canExport&&<button type="button" className="icon-action" data-action="export" title={t('export')} aria-label={t('export')} onClick={onExport}><Glyph name="download"/></button>}
  <button type="button" className="icon-action ghost" data-action="theme" title={themeLabel} aria-label={themeLabel} onClick={()=>setTheme(current=>current==='dark'?'light':'dark')}><Glyph name={theme==='dark'?'sun':'moon'}/></button>
  <button type="button" className="icon-action" data-action="language" title={langLabel} aria-label={langLabel} data-language={lang} onClick={()=>setLang(current=>current==='zh'?'en':'zh')}><Glyph name="globe"/></button>
 </div>;
}
