import {parseROM} from './parser.js';
self.onmessage=({data})=>{try{self.postMessage({report:parseROM(new Uint8Array(data.buffer),data.name)});}catch(error){self.postMessage({error:String(error.message||error)});}};
