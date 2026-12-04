// Exercise the actual single-file production artifact in a disconnected Chromium context.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {createTestROM,createPstateROM} from '../tests/fixtures/rom.js';

const html=resolve(process.env.VBIOS_HTML||'dist/index.html');
const screenshots=process.env.VBIOS_SCREENSHOTS==='1';
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({locale:'zh-CN',colorScheme:'light',viewport:{width:1440,height:1000},offline:true,acceptDownloads:true});
const page=await context.newPage();
const errors=[],requests=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
await context.route(/^https?:/i,route=>route.abort());
const check=async (locator,count,label)=>{
 await page.waitForFunction(({selector,count})=>document.querySelectorAll(selector).length===count,{selector:locator,count},{timeout:5000});
 console.log('PASS:',label);
};
const openCount=(n,label)=>check('tr.detail',n,label);
const rows=()=>page.locator('dialog[open] tr.frow');
const directory=()=>page.locator('main .table-directory .table-row');
const nav=name=>page.locator('.nav').filter({hasText:name});
const theme=()=>page.locator('header [data-action=theme]');
const language=()=>page.locator('header button[data-action=language]');
const headers=()=>page.locator('table.field-table thead th');
async function switchLanguage(expected){
 await language().click();
 await page.waitForFunction(expected=>document.querySelector('.app')?.dataset.language===expected&&document.documentElement.lang===(expected==='zh'?'zh-CN':'en'),expected,{timeout:5000});
 assert.equal(await language().getAttribute('data-language'),expected);
}
async function switchEmptyLanguage(){
 for(const expected of ['en','zh']){
  await language().click();
  await page.waitForFunction(expected=>document.querySelector('.app')?.dataset.language===expected&&document.documentElement.lang===(expected==='zh'?'zh-CN':'en'),expected,{timeout:5000});
  assert.equal(await language().getAttribute('data-language'),expected);
 }
 console.log('PASS: language toggle before ROM import');
}
const load=async (slot,variant)=>page.locator('input[type=file]').nth(slot).setInputFiles({name:'test-fixture-'+'abc'[slot]+'.rom',mimeType:'application/octet-stream',buffer:Buffer.from(createTestROM(variant))});
try{
 await page.goto(pathToFileURL(html).href);
 assert.equal(new URL(page.url()).protocol,'file:');
 await page.locator('.empty').waitFor();
 assert.equal(await language().getAttribute('data-language'),'zh');
 await switchEmptyLanguage();
 assert.equal(await page.locator('header .sub, aside .sidefoot, main .tag').count(),0);
 assert.equal(await page.locator('header .brand strong').textContent(),'VBIOS Explorer');
 console.log('PASS: no redundant branding or privacy labels');
 assert.equal(await page.getByRole('button',{name:/^Demo$|^演示$/}).count(),0);
 assert.equal(await page.locator('aside .sym').count(),0);
 assert.equal(await page.locator('header .chips').count(),0);
 const romMenu=page.locator('header select.rom-dropdown');
 assert.equal(await romMenu.count(),1);
 assert.equal(await page.locator('header .rom-nav, header .import-action, main button').count(),0);
 assert.ok(await romMenu.locator('option[value="import-B"]').isDisabled());
 assert.ok(await romMenu.locator('option[value="import-C"]').isDisabled());
 const centered=async()=>{const header=await page.locator('header').boundingBox(),menu=await romMenu.boundingBox();assert.ok(Math.abs((header.x+header.width/2)-(menu.x+menu.width/2))<=2);};
 await centered();
 assert.equal(await page.getByRole('button',{name:'导出 JSON',exact:true}).count(),0);
 const [chooserA]=await Promise.all([page.waitForEvent('filechooser'),romMenu.selectOption('import-A')]);
 await chooserA.setFiles({name:'test-fixture-a.rom',mimeType:'application/octet-stream',buffer:Buffer.from(createTestROM(0))});
 await page.locator('.overview-dashboard').waitFor({timeout:15000});
 assert.equal(await page.locator('.overview-cards .card').count(),4);
 // The loaded overview is a passive dashboard, including on ROMs without BIT P.
 const passive=async()=>{
  assert.equal(await page.locator('main table, main button, main input, main select, main details, main [role=button], main a[href], main [tabindex]').count(),0);
  assert.ok(await page.locator('.overview-panel').count()>=1);
  assert.ok(await page.locator('.overview-image-strip > div').count()>0);
  assert.equal(await page.locator('.overview-panel h2').filter({hasText:/VFE|解析模块分布|置信度|功耗通道关系|低功耗档位配置/}).count(),0);
 };
 await passive();
 if(screenshots){await mkdir('docs/screenshots',{recursive:true});await page.screenshot({path:'docs/screenshots/overview.png',animations:'disabled'});}
 await nav('性能 / 功耗').click();
 assert.equal(await page.locator('.overview-dashboard').count(),0);
 assert.equal(await page.locator('main .table-directory').count(),1);
 await nav('概览').click();
 await passive();
 console.log('PASS: automatic overview charts, zero controls/tables; raw directory remains in power page');
 const sizes=await page.locator('.overview-cards .card').evaluateAll(cards=>cards.map(c=>({w:c.offsetWidth,h:c.offsetHeight})));
 assert.ok(sizes.every(s=>Math.abs(s.w-sizes[0].w)<=1&&Math.abs(s.h-sizes[0].h)<=1&&s.h<=100));
 assert.equal(await page.locator('main .foot').count(),0);
 assert.equal(await page.locator('header select').count(),1);
 await centered();
 assert.equal(await romMenu.inputValue(),'overview');
 assert.equal(await romMenu.locator('option[value="import-B"]').isDisabled(),false);
 assert.equal(await page.locator('.compact-tools button').count(),3);
 console.log('PASS: compact equal-sized overview cards and icon-only toolbar');
 assert.equal(await page.locator('header .import-action').count(),0);
 assert.equal(await page.getByRole('button',{name:'导入对比 ROM',exact:true}).count(),0);
 await nav('BIOS 对比').click();
 await page.getByRole('button',{name:'导入对比 ROM',exact:true}).waitFor();
 await nav('BIT 数据表').click();
 await directory().first().waitFor();
 assert.equal(await page.locator('dialog[open]').count(),0);
 await directory().filter({hasText:'M · 显存配置'}).locator('button.table-name').click();
 await page.locator('dialog[open]').waitFor();
 await rows().first().waitFor();
 assert.equal(await page.locator('dialog[open] select[aria-label="表 / 结构"] option').count()>1,true);
 await openCount(0,'modal opens with details collapsed');
 const dim=await page.locator('dialog[open]').boundingBox();
 assert.ok(dim.width>=1200&&dim.height>=800);
 await page.locator('dialog[open] select[aria-label="表 / 结构"]').selectOption({index:1});
 if(await page.locator('.record-matrix').count()){assert.ok(await page.locator('.record-matrix thead th').count()>2);await page.locator('.matrix-value').first().click();await page.locator('.matrix-detail').waitFor();await page.getByRole('button',{name:'竖排',exact:true}).click();}
 await rows().first().locator('td').first().click();
 await openCount(1,'row detail inside modal');
 assert.equal(await page.locator('dialog[open] [data-action=theme], dialog[open] [data-action=language]').count(),0);
 assert.equal(await page.locator('dialog[open] .modal-head button').count(),1);
 assert.deepEqual(await headers().allTextContents(),['字段','解析值']);
 assert.equal(await page.locator('dialog[open] tr.detail').getByText('解析依据',{exact:true}).count(),0);
 assert.equal(await page.locator('dialog[open] select[aria-label="记录"]').inputValue(),'');
 assert.ok(await page.locator('dialog[open] tr.detail button.off').count()>0);
 await page.keyboard.press('Escape');
 await page.locator('dialog[open]').waitFor({state:'detached'});
 await theme().click();
 await switchLanguage('en');
 await directory().filter({hasText:/M · /}).locator('button.table-name').click();
 await page.locator('dialog[open]').waitFor();
 assert.deepEqual(await headers().allTextContents(),['Field','Decoded value']);
 await page.keyboard.press('Escape');
 await page.locator('dialog[open]').waitFor({state:'detached'});
 await switchLanguage('zh');
 await directory().filter({hasText:'M · 显存配置'}).locator('button.table-name').click();
 await page.locator('dialog[open] select[aria-label="表 / 结构"]').selectOption({index:1});
 if(await page.locator('.record-matrix').count())await page.getByRole('button',{name:'竖排',exact:true}).click();
 await rows().first().waitFor();
 console.log('PASS: global theme/language, all records, value-first modal and hidden source attribution');
 await page.locator('dialog[open] .modal-search').fill('nonexistent-field-1234');
 await page.locator('dialog[open] .empty-small').waitFor();
 await page.locator('dialog[open] .modal-search').fill('');
 await rows().first().waitFor();
 await openCount(0,'search clears row expansion');
 if(screenshots){
  await mkdir('docs/screenshots',{recursive:true});
  await page.screenshot({path:'docs/screenshots/dark.png',animations:'disabled'});
 }
 await page.keyboard.press('Escape');
 await page.locator('dialog[open]').waitFor({state:'detached'});
 await theme().click();
 await directory().filter({hasText:'M · 显存配置'}).locator('button.table-name').click();
 await page.locator('dialog[open] select[aria-label="表 / 结构"]').selectOption({index:1});
 if(screenshots)await page.screenshot({path:'docs/screenshots/light.png',animations:'disabled'});
 await page.keyboard.press('Escape');
 await page.locator('dialog[open]').waitFor({state:'detached'});
 await directory().filter({hasText:'M · 显存配置'}).locator('button.table-name').click();
 await rows().first().locator('td').first().click();
 await page.locator('dialog[open] tr.detail button.off').first().click();
 await page.locator('.hexgrid').waitFor();
 assert.equal(await page.locator('dialog[open]').count(),0);
 await nav('BIT 数据表').click();
 await page.locator('main input.search').fill('显存配置');
 assert.ok(await directory().count()>=1);
 await page.locator('main input.search').fill('');
 console.log('PASS: grouped directory, modal table selection, record search, theme/language, Escape and offset navigation');
 const [chooserB]=await Promise.all([page.waitForEvent('filechooser'),romMenu.selectOption('import-B')]);
 await chooserB.setFiles({name:'test-fixture-b.rom',mimeType:'application/octet-stream',buffer:Buffer.from(createTestROM(1))});
 await page.locator('.overview-dashboard[data-rom-count="2"]').waitFor({timeout:15000});
 const [chooserC]=await Promise.all([page.waitForEvent('filechooser'),romMenu.selectOption('import-C')]);
 await chooserC.setFiles({name:'test-fixture-c.rom',mimeType:'application/octet-stream',buffer:Buffer.from(createTestROM(0))});
 await page.locator('.overview-dashboard[data-rom-count="3"]').waitFor({timeout:15000});
 await passive();
 assert.equal(await page.locator('.overview-cards .card').count(),4);
 assert.equal(await page.locator('.overview-cards .metric').count(),12);
 assert.equal(await page.locator('.multi-file-legend [data-rom-slot]').count(),3);
 assert.equal(await page.locator('.multi-diff-card').count(),2);
 if(screenshots)await page.screenshot({path:'docs/screenshots/overview.png',animations:'disabled'});
 await nav('BIT 数据表').click();
 assert.equal(await page.locator('header select.rom-dropdown').count(),1);
 assert.equal(await page.locator('main .rom-picker').count(),0);
 await page.getByLabel('当前 ROM',{exact:true}).selectOption('C');
 assert.equal(await page.getByLabel('当前 ROM',{exact:true}).inputValue(),'C');
 await nav('十六进制').click();
 assert.equal(await page.getByLabel('当前 ROM',{exact:true}).inputValue(),'C');
 await page.getByLabel('当前 ROM',{exact:true}).selectOption('B');
 await nav('概览').click();await passive();
 assert.equal(await romMenu.inputValue(),'overview');
 await centered();
 assert.equal(await page.locator('.overview-dashboard').getAttribute('data-rom-count'),'3');
 await nav('BIOS 对比').click();
 assert.equal(await page.locator('header select.rom-dropdown').count(),1);
 await page.getByLabel('对照 ROM',{exact:true}).selectOption('B');
 await page.locator('.nav.active').filter({hasText:'BIOS 对比'}).waitFor({timeout:15000});
 await page.locator('.cards').waitFor();
 await page.locator('main .table-row .table-name').first().click();
 await page.locator('dialog[open]').waitFor();
 assert.deepEqual(await headers().allTextContents(),['字段','ROM A','ROM B']);
 await rows().first().click();
 await openCount(1,'comparison retains raw values and offsets on demand');
 await page.keyboard.press('Escape');
 await page.locator('main').getByRole('button',{name:'更换对照 B',exact:true}).waitFor();
 assert.equal(await page.locator('.compare-file').count(),2);
 await page.getByLabel('对照 ROM',{exact:true}).selectOption('C');
 assert.ok((await page.locator('.compare-file').last().innerText()).includes('ROM C'));
 await centered();
 await page.setViewportSize({width:480,height:900});await centered();
 await page.setViewportSize({width:1440,height:1000});
 console.log('PASS: single centered dropdown, A/B/C chooser imports, overview and detail switching at desktop/mobile widths');
 const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'导出 JSON',exact:true}).click()]);
 assert.equal(download.suggestedFilename(),'vbios-report.json');
 const report=JSON.parse(await readFile(await download.path(),'utf8'));
 assert.ok(report.A.fields.length>0&&report.B.fields.length>0&&report.C.fields.length>0);
 // Use synthetic GP104 geometry to exercise the actual combined chart, not just model tests.
 for(const slot of [0,1,2]){
  await page.locator('input[type=file]').nth(slot).setInputFiles({name:'pstate-'+slot+'.rom',mimeType:'application/octet-stream',buffer:Buffer.from(createPstateROM(slot))});
  await page.locator('.multi-file-legend').getByText('pstate-'+slot+'.rom',{exact:false}).waitFor({timeout:15000});
 }
 const chart=page.locator('.pstate-figure');
 await chart.waitFor({timeout:15000});
 assert.equal(await chart.count(),1);
 assert.equal(await chart.locator('svg').count(),1);
 assert.equal(await chart.getAttribute('data-state-count'),'3');
 for(const p of ['P0','P5','P8'])assert.ok(await chart.locator('[data-pstate="'+p+'"]').count()>0);
 for(const s of ['A','B','C'])assert.ok(await chart.locator('[data-rom-series="'+s+'"]').count()>0);
 await passive();
 if(screenshots)await page.screenshot({path:'docs/screenshots/pstate.png',animations:'disabled'});
 console.log('PASS: all P-State groups in one passive SVG with A/B/C series');
 assert.deepEqual(errors,[]);
 assert.deepEqual(requests,[]);
 console.log('PASS: file://, offline ROM import, worker, comparison and JSON export; zero HTTP(S) requests and page errors');
}catch(error){
 // Preserve diagnostic output instead of hiding browser failures behind locator timeouts.
 const details=await page.evaluate(()=>({
  documentLanguage:document.documentElement.lang,
  appLanguage:document.querySelector('.app')?.dataset.language,
  buttonLanguage:document.querySelector('[data-action=language]')?.dataset.language,
  headers:[...document.querySelectorAll('thead th')].map(el=>({text:el.textContent,scope:el.scope,column:el.dataset.column})),
  openRows:document.querySelectorAll('tr.frow.open').length,
  body:document.body.innerText.slice(0,3000)
 })).catch(e=>({evaluationError:String(e)}));
 console.error('BROWSER FAILURE',JSON.stringify({details,errors,requests,error:String(error)},null,2));
 await mkdir('qa-failure',{recursive:true});
 await writeFile('qa-failure/state.json',JSON.stringify({details,errors,requests,error:String(error)},null,2));
 await page.screenshot({path:'qa-failure/screenshot.png'}).catch(()=>{});
 throw error;
}finally{
 await context.close();
 await browser.close();
}
