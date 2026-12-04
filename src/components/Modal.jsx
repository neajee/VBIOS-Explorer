import {useEffect,useRef} from 'react';
// Native dialog provides focus trapping, Escape handling and inert background.
export default function Modal({title,close,children,tools}){
 const ref=useRef(null);
 useEffect(()=>{const el=ref.current;const previous=document.activeElement;if(!el.open)el.showModal();return()=>{if(el.open)el.close();if(previous?.isConnected)previous.focus();};},[]);
 return <dialog ref={ref} className="table-modal" aria-labelledby="table-modal-title" onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}}}>
  <div className="modal-head"><h2 id="table-modal-title">{title}</h2><div className="grow"/>{tools}<button type="button" className="modal-close" aria-label="Close / 关闭" title="Close / 关闭" onClick={close}>×</button></div>
  {children}
 </dialog>;
}
