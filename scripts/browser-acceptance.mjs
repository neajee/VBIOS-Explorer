// Exercise the actual single-file production artifact in a disconnected Chromium context.
import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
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
const theme=()=>page.locator('header button.ghost');
const load=async (slot,variant)=>page.locator('input[type=file]').nth(slot).setInputFiles({name:'test-fixture-'+(slot?'b':'a')+'.rom',mimeType:'application/octet-stream',buffer:Buffer.from(createTestROM(variant))});
try{
 await page.goto(pathToFileURL(html).href);
 assert.equal(new URL(page.url()).protocol,'file:');
 await page.locator('.empty').waitFor();
 assert.equal(await page.getByRole('button',{name:/^Demo$|^演示$/}).count(),0);
 await load(0,0);
 await rows().first().waitFor({timeout:15000});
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
 await page.locator('header select').selectOption('en');
 await openCount(1,'English switch preserves expansion');
 await page.locator('header select').selectOption('zh');
 await openCount(1,'Chinese switch preserves expansion');
 assert.equal(await page.locator('tr.frow.open td').first().textContent(),selectedKey);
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
 const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'导出 JSON',exact:true}).click()]);
 assert.equal(download.suggestedFilename(),'vbios-report.json');
 const report=JSON.parse(await readFile(await download.path(),'utf8'));
 assert.ok(report.A.fields.length>0&&report.B.fields.length>0);
 assert.deepEqual(errors,[]);
 assert.deepEqual(requests,[]);
 console.log('PASS: file://, offline ROM import, worker, comparison and JSON export; zero HTTP(S) requests and page errors');
}finally{
 await context.close();
 await browser.close();
}
