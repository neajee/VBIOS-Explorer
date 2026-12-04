import {readdir,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const names=await readdir(new URL('../dist/',import.meta.url));
assert.deepEqual(names,['index.html'],'Build must be a single HTML file');
const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
assert(!/<script\b[^>]*\bsrc\s*=/i.test(html),'External scripts are forbidden');
assert(!/<link\b[^>]*\brel=["']stylesheet/i.test(html),'External CSS is forbidden');
assert(html.includes('Content-Security-Policy'),'Production CSP is required');
console.log('Single-file build verified:',Buffer.byteLength(html),'bytes');

assert(!/demoROM|createTestROM|Synthetic demo only|合成演示/.test(html),'Test fixture or demo text leaked into production');
