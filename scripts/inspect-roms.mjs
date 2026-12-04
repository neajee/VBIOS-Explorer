// Local QA: never commit supplied ROMs.
import {readFile,writeFile} from 'node:fs/promises';
import {parseROM} from '../src/core/parser.js';
for(const path of process.argv.slice(2)){
 const bytes=await readFile(path),r=parseROM(bytes,path);
 const p=r.fields.filter(f=>f.key.startsWith('P v2 · '));
 console.log(JSON.stringify({file:path,images:r.images.map(x=>({base:x.base,length:x.length,type:x.type})),fields:r.fields.length,pFields:p.length,warnings:r.warnings},null,2));
 await writeFile(path+'.report.json',JSON.stringify(r,null,2));
}
