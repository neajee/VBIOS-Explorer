import {useMemo,useState} from 'react';
import {compareFields,countDifferent} from '../core/compare.js';
import {hex,PAGE_SIZE} from '../core/format.js';
import {tr,localize,fieldValue} from '../i18n/index.js';
export default function Compare({a,b,lang,jump}){
 const t=k=>tr(lang,k),[page,setPage]=useState(0),[offset,setOffset]=useState(0);
 const diff=useMemo(()=>b?compareFields(a.report,b.report):[],[a,b]);
 const count=useMemo(()=>b?countDifferent(a.bytes,b.bytes):0,[a,b]);
 if(!b)return <div className="panel empty-small">{t('needB')}</div>;
 const max=Math.max(a.bytes.length,b.bytes.length),rows=[];for(let i=offset;i<Math.min(max,offset+PAGE_SIZE);i++)if(a.bytes[i]!==b.bytes[i])rows.push(i);
 const v=(f)=>f?fieldValue(lang,f):'—',byte=(x)=>x===undefined?'—':hex(x,2);
 return <><div className="metrics"><div className="metric"><small>{t('diffFields')}</small><strong>{diff.length}</strong></div><div className="metric"><small>{t('diffBytes')}</small><strong>{count.toLocaleString()}</strong></div></div><section className="panel"><div className="scroll"><table><thead><tr><th>{t('field')}</th><th>ROM A</th><th>ROM B</th><th>{t('offset')}</th></tr></thead><tbody>{diff.slice(page*200,(page+1)*200).map(d=><tr key={d.key}><td>{localize(lang,d.key)}</td><td>{v(d.a)}</td><td>{v(d.b)}</td><td>{d.a?.offset!=null?<button className="text-button link" onClick={()=>jump(d.a.offset,d.a.size)}>{hex(d.a.offset,6)}</button>:'—'}</td></tr>)}</tbody></table>{!diff.length&&<p className="empty-small">{t('noDiff')}</p>}</div><div className="toolbar"><button disabled={!page} onClick={()=>setPage(page-1)}>{t('prev')}</button><button disabled={(page+1)*200>=diff.length} onClick={()=>setPage(page+1)}>{t('next')}</button></div></section><section className="panel"><div className="toolbar"><h3>{t('byteDiff')} · {hex(offset,6)}</h3><button disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-PAGE_SIZE))}>{t('prev')}</button><button disabled={offset+PAGE_SIZE>=max} onClick={()=>setOffset(offset+PAGE_SIZE)}>{t('next')}</button></div><div className="scroll"><table><thead><tr><th>{t('offset')}</th><th>A</th><th>B</th></tr></thead><tbody>{rows.map(i=><tr key={i}><td>{i<a.bytes.length?<button className="text-button link" onClick={()=>jump(i)}>{hex(i,6)}</button>:hex(i,6)}</td><td>{byte(a.bytes[i])}</td><td>{byte(b.bytes[i])}</td></tr>)}</tbody></table>{!rows.length&&<p className="empty-small">{t('noDiff')}</p>}</div></section></>;
}
