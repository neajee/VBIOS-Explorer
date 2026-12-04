import {useState,Fragment} from 'react';
import {tr} from '../i18n/index.js';
import {displayName,displayValue} from '../core/display-values.js';
import {hex} from '../core/format.js';
const COLS=32,ROWS=80;
export default function RecordMatrix({matrix,lang,jump,follow}){
 const t=k=>tr(lang,k),[column,setColumn]=useState(0),[row,setRow]=useState(0),[active,setActive]=useState(null);
 const cp=Math.min(column,Math.max(0,Math.ceil(matrix.columns.length/COLS)-1)),rp=Math.min(row,Math.max(0,Math.ceil(matrix.rows.length/ROWS)-1));
 const cols=matrix.columns.slice(cp*COLS,(cp+1)*COLS),rows=matrix.rows.slice(rp*ROWS,(rp+1)*ROWS);
 const detail=active&&matrix.rows.find(r=>r.key===active.key)?.cells.get(active.id)?.field;
 return <div className="matrix-wrap">
 <div className="matrix-scroll" tabIndex={0} aria-label={t('horizontalRecords')}>
 <table className="record-matrix"><thead><tr><th scope="col">{t('field')}</th>{cols.map(id=><th scope="col" key={id}>{displayName(lang,id)}</th>)}</tr></thead><tbody>
 {rows.map(r=><tr key={r.key}><th scope="row">{displayName(lang,r.leaf)}{r.occurrence>0?' ('+(r.occurrence+1)+')':''}</th>{cols.map(id=>{const item=r.cells.get(id);return <td key={id}>{item?<button className="matrix-value" aria-pressed={active?.key===r.key&&active?.id===id} onClick={()=>setActive(a=>a?.key===r.key&&a?.id===id?null:{key:r.key,id})}>{displayValue(lang,item.field)}</button>:<span className="muted">—</span>}</td>;})}</tr>)}
 </tbody></table></div>
 {detail&&<div className="matrix-detail"><strong>{displayName(lang,active.id)} · {displayName(lang,matrix.rows.find(r=>r.key===active.key).leaf)}</strong><code>{detail.raw||'—'}</code><span>{t('originalValue')}: {detail.value}</span>{detail.offset!=null&&<button className="off" onClick={()=>jump(detail.offset,detail.size)}>{hex(detail.offset,6)}</button>}{detail.target!=null&&<><button className="off" onClick={()=>jump(detail.target,1)}>{t('target')} {hex(detail.target,6)}</button>{follow&&<button onClick={()=>follow(detail.target)}>{t('linkedRecord')}</button>}</>}</div>}
 <div className="matrix-pager pager actions"><button disabled={!cp} onClick={()=>{setColumn(cp-1);setActive(null);}}>{t('prevColumns')}</button><button disabled={(cp+1)*COLS>=matrix.columns.length} onClick={()=>{setColumn(cp+1);setActive(null);}}>{t('nextColumns')}</button><span className="muted">{cp*COLS+1}–{Math.min((cp+1)*COLS,matrix.columns.length)} / {matrix.columns.length} {t('recordCount')}</span><div className="grow"/><button disabled={!rp} onClick={()=>{setRow(rp-1);setActive(null);}}>{t('prev')}</button><button disabled={(rp+1)*ROWS>=matrix.rows.length} onClick={()=>{setRow(rp+1);setActive(null);}}>{t('next')}</button><span className="muted">{rp*ROWS+1}–{Math.min((rp+1)*ROWS,matrix.rows.length)} / {matrix.rows.length} {t('fieldCount')}</span></div>
 </div>;
}
