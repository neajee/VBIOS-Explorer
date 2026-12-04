// Exercise the actual single-file production artifact in a disconnected Chromium context.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {createTestROM} from '../tests/fixtures/rom.js';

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
const theme=()=>page.locator('dialog[open] [data-action=theme], header [data-action=theme]').last();
const language=()=>page.locator('dialog[open] button[data-action=language], header button[data-action=language]').last();
const headers=()=>page.locator('table.field-table thead th');
async function switchLanguage(expected,caption){
 const before=await language().getAttribute('data-language');
 assert.notEqual(before,expected,'Language must actually change');
 // Verify the button state, document state and rendered header independently.
 await language().click();
 await page.waitForFunction(({expected,caption})=>{
  const root=document.querySelector('.app'),button=document.querySelector('button[data-action=language]'),header=document.querySelector('table.field-table th[data-column=note]');
  return root?.dataset.language===expected&&button?.dataset.language===expected&&document.documentElement.lang===(expected==='zh'?'zh-CN':'en')&&header?.textContent.trim()===caption;
 },{expected,caption},{timeout:5000});
 const header=page.locator('dialog[open]').getByRole('columnheader',{name:caption,exact:true});
 assert.equal(await header.count(),1,'Expected an accessible translated column header');
 assert.ok(await header.isVisible(),'Translated header must be visible');
 console.log('PASS: language',before,'->',expected,JSON.stringify(await headers().allTextContents()));
}
async function switchEmptyLanguage(){
 for(const expected of ['en','zh']){
  await language().click();
  await page.waitForFunction(expected=>document.querySelector('.app')?.dataset.language===expected&&document.documentElement.lang===(expected==='zh'?'zh-CN':'en'),expected,{timeout:5000});
  assert.equal(await language().getAttribute('data-language'),expected);
 }
 console.log('PASS: language toggle before ROM import');
}
const load=async (slot,variant)=>page.locator('input[type=file]').nth(slot).setInputFiles({name:'test-fixture-'+(slot?'b':'a')+'.rom',mimeType:'application/octet-stream',buffer:Buffer.from(createTestROM(variant))});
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
 assert.equal(await page.locator('header .import-action').count(),0);
 assert.equal(await page.getByRole('button',{name:'导入 ROM',exact:true}).count(),1);
 assert.equal(await page.getByRole('button',{name:'导出 JSON',exact:true}).count(),0);
 await load(0,0);
 await directory().first().waitFor({timeout:15000});
 assert.equal(await page.locator('.overview-cards .card').count(),7);
 const sizes=await page.locator('.overview-cards .card').evaluateAll(cards=>cards.map(c=>({w:c.offsetWidth,h:c.offsetHeight})));
 assert.ok(sizes.every(s=>Math.abs(s.w-sizes[0].w)<=1&&Math.abs(s.h-sizes[0].h)<=1&&s.h<=100));
 assert.equal(await page.locator('main .foot').count(),0);
 assert.equal(await page.locator('header select').count(),0);
 assert.equal(await page.locator('.compact-tools button').count(),3);
 console.log('PASS: compact equal-sized overview cards and icon-only toolbar');
 assert.equal(await page.locator('header .import-action').count(),1);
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
 await rows().first().locator('td').first().click();
 await openCount(1,'row detail inside modal');
 await theme().click();
 await openCount(1,'theme switch preserves expansion in modal');
 await switchLanguage('en','Description');
 await openCount(1,'language switch preserves expansion in modal');
 await switchLanguage('zh','说明');
 assert.ok(await page.locator('dialog[open]').isVisible());
 await page.locator('dialog[open] .modal-search').fill('nonexistent-field-1234');
 await page.locator('dialog[open] .empty-small').waitFor();
 await page.locator('dialog[open] .modal-search').fill('');
 await rows().first().waitFor();
 await openCount(0,'search clears row expansion');
 if(screenshots){
  await mkdir('docs/screenshots',{recursive:true});
  await page.screenshot({path:'docs/screenshots/dark.png',animations:'disabled'});
 }
 await theme().click();
 if(screenshots)await page.screenshot({path:'docs/screenshots/light.png',animations:'disabled'});
 await page.keyboard.press('Escape');
 await page.locator('dialog[open]').waitFor({state:'detached'});
 await directory().filter({hasText:'M · 显存配置'}).locator('button.table-name').click();
 await rows().first().locator('button.off').click();
 await page.locator('.hexgrid').waitFor();
 assert.equal(await page.locator('dialog[open]').count(),0);
 await nav('BIT 数据表').click();
 await page.locator('main input.search').fill('显存配置');
 assert.ok(await directory().count()>=1);
 await page.locator('main input.search').fill('');
 console.log('PASS: grouped directory, modal table selection, record search, theme/language, Escape and offset navigation');
 await load(1,1);
 await page.locator('.nav.active').filter({hasText:'BIOS 对比'}).waitFor({timeout:15000});
 await page.locator('.cards').waitFor();
 await page.locator('main .table-row .table-name').first().click();
 await page.locator('dialog[open]').waitFor();
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'更换对比 ROM',exact:true}).waitFor();
 assert.equal(await page.locator('.compare-file').count(),2);
 console.log('PASS: minimal import toolbar, text-only white navigation, contextual comparison import');
 const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'导出 JSON',exact:true}).click()]);
 assert.equal(download.suggestedFilename(),'vbios-report.json');
 const report=JSON.parse(await readFile(await download.path(),'utf8'));
 assert.ok(report.A.fields.length>0&&report.B.fields.length>0);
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
