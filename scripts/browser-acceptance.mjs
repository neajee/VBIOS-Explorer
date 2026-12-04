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
const rows=()=>page.locator('tr.frow');
const nav=name=>page.locator('.nav').filter({hasText:name});
const theme=()=>page.locator('[data-action=theme]');
const language=()=>page.locator('button[data-action=language]');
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
 const header=page.getByRole('columnheader',{name:caption,exact:true});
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
 await rows().first().waitFor({timeout:15000});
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
 await rows().first().waitFor();
 await openCount(0,'v3 default: all details collapsed');
 await rows().nth(1).locator('td').nth(1).click();
 await rows().nth(2).locator('td').last().click();
 await openCount(2,'value and description cells open independent rows');
 await rows().nth(1).locator('td').first().click();
 await openCount(1,'click same row closes only that row');
 const selectedKey=await page.locator('tr.frow.open td').first().textContent();
 await theme().click();
 await openCount(1,'theme switch preserves expansion');
 assert.equal(await page.locator('.nav.active').evaluate(el=>getComputedStyle(el).color),'rgb(255, 255, 255)');
 assert.equal(await page.locator('.nav:not(.active)').first().evaluate(el=>getComputedStyle(el).color),'rgb(245, 245, 245)');
 await switchLanguage('en','Description');
 await openCount(1,'English switch preserves expansion');
 await switchLanguage('zh','说明');
 await openCount(1,'Chinese switch preserves expansion');
 assert.equal(await page.locator('tr.frow.open td').first().textContent(),selectedKey);
 await switchLanguage('en','Description');
 await openCount(1,'repeat language switch keeps expansion');
 await switchLanguage('zh','说明');
 await page.locator('input.search').fill('显存配置');
 await openCount(0,'search intentionally collapses details as in v3');
 await page.locator('input.search').fill('');
 await openCount(0,'clearing search remains collapsed');
 const tokenRow=rows().filter({hasText:'M · 显存配置'}).first();
 await tokenRow.locator('td').first().click();
 await page.getByRole('button',{name:'查看该 Token 的全部子字段',exact:true}).click();
 await page.locator('.fchip').waitFor();
 await rows().first().waitFor();
 await openCount(0,'Token child view starts collapsed');
 await page.getByRole('button',{name:'全部结构',exact:true}).click();
 await page.locator('tr.sub').first().waitFor();
 await rows().first().locator('td').first().click();
 await openCount(1,'child field details');
 await page.getByRole('button',{name:'隐藏空指针',exact:true}).click();
 await openCount(0,'filter change collapses details as in v3');
 await page.getByRole('button',{name:'全部结构',exact:true}).click();
 await rows().first().locator('td').first().click();
 await rows().nth(1).locator('td').nth(1).click();
 await openCount(2,'multiple child rows expanded');
 if(screenshots){
  await mkdir('docs/screenshots',{recursive:true});
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  await page.screenshot({path:'docs/screenshots/dark.png',animations:'disabled'});
 }
 await theme().click();
 await openCount(2,'light theme keeps child expansion');
 if(screenshots){
  assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
  await page.screenshot({path:'docs/screenshots/light.png',animations:'disabled'});
 }
 await rows().first().locator('button.off').click();
 await page.locator('.hexgrid').waitFor();
 await page.locator('.insp').waitFor();
 console.log('PASS: offset opens hex inspector instead of toggling row');
 await nav('BIT 数据表').click();
 await openCount(0,'navigation resets expansion as in v3');
 await rows().first().locator('td').first().click();
 await openCount(1,'row re-open');
 await nav('BIT 数据表').click();
 await openCount(0,'same-page navigation resets as in v3');
 await load(1,1);
 await page.locator('.nav.active').filter({hasText:'BIOS 对比'}).waitFor({timeout:15000});
 await page.locator('.cards').waitFor();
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
