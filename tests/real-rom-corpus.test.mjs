import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {basename} from 'node:path';
import {parseROM} from '../src/core/parser.js';
// Opt-in local corpus. Never commit the proprietary ROM files.
for(const p of (process.env.VBIOS_ROM_PATHS||'').split('|').filter(Boolean))test('Corpus: '+basename(p),()=>{
 const b=readFileSync(p),r=parseROM(b,basename(p));
 assert(r.images.length>0,'PCI images missing');
 for(const f of r.fields){if(f.offset!==null)assert(Number.isSafeInteger(f.offset)&&f.offset>=0&&f.offset+f.size<=b.length,f.key);if(f.target!=null)assert(f.target>=0&&f.target<b.length,f.key);}
 if(r.powerAudit?.status==='integrated')assert.equal(r.powerAudit.representedTables,32);
 if(r.corpusAudit?.vfe)assert.equal(r.corpusAudit.vfe.invalidLinks,0);
 console.log(JSON.stringify({name:r.name,fields:r.fields.length,images:r.images.length,warnings:r.warnings,init:r.initAudit?.count}));
});
