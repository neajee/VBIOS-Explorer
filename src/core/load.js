import ParseWorker from './parser.worker.js?worker&inline';
import {validSize} from './format.js';
// Each import owns a worker. Cancellation terminates obsolete work.
export function analyze(bytes,name,signal){
 if(!validSize(bytes.byteLength))return Promise.reject(new RangeError('ROM size must be 1 byte to 32 MiB'));
 return new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(new DOMException('Aborted','AbortError'));return;}
  const worker=new ParseWorker();
  let timer;
  const finish=(fn,value)=>{clearTimeout(timer);worker.terminate();signal?.removeEventListener('abort',abort);fn(value);};
  const abort=()=>finish(reject,new DOMException('Aborted','AbortError'));
  signal?.addEventListener('abort',abort,{once:true});
  timer=setTimeout(()=>finish(reject,new Error('ROM analysis timed out')),30000);
  worker.onmessage=({data})=>data.error?finish(reject,new Error(data.error)):finish(resolve,{name,bytes,report:data.report});
  worker.onerror=()=>finish(reject,new Error('ROM analysis worker failed'));
  const copy=bytes.slice().buffer;
  try{worker.postMessage({buffer:copy,name},[copy]);}catch(e){finish(reject,e);}
 });
}
