// Optional browser test using a local HTTP adapter and mock Workers AI/D1.
// Run with installed playwright and Chromium; no account or network required.
import http from 'node:http';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import worker from '../src/worker.mjs';
import {sampleXlsx,samplePDF,largeXlsx} from './fixtures.mjs';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const db=new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys=ON');db.exec(readFileSync(new URL('../migrations/0001_init.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('../migrations/0002_gadgets.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('../migrations/0003_workspace_plus.sql',import.meta.url),'utf8'));
function prepared(sql,args=[]){return {bind(...a){return prepared(sql,a)},async first(){return db.prepare(sql).get(...args)??null},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return db.prepare(sql).run(...args)}}}
const env={WORKSPACE_TOKEN:'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG',DAILY_AI_CALLS:'5',
  DB:{prepare:prepared,async batch(stmts){db.exec('BEGIN');try{for(const s of stmts)await s.run();db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}}},
  AI:{async run(){return {choices:[{message:{content:'Your sample project plan: define goals, assign actions, review results.'}}]};}},
  ASSETS:{async fetch(req){const path=new URL(req.url).pathname;const file=path==='/'?'index.html':path.slice(1);if(!/^(?:[a-z-]+\.(?:js|html|css)|vendor\/pdf\/[a-zA-Z0-9_./-]+)$/.test(file)||file.includes('..'))return new Response('Not found',{status:404});let data;try{data=readFileSync(new URL('../public/'+file,import.meta.url));}catch{return new Response('Not found',{status:404});}const type=/\.m?js$/.test(file)?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'application/octet-stream';return new Response(data,{headers:{'Content-Type':type,'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; worker-src 'self' blob:; img-src 'self' data:; frame-ancestors 'none'"}});}}
};
let server;
try{
  server=http.createServer(async(req,res)=>{const chunks=[];for await (const c of req)chunks.push(c);const r=new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)});const out=await worker.fetch(r,env);res.writeHead(out.status,Object.fromEntries(out.headers));res.end(Buffer.from(await out.arrayBuffer()));});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:950}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',d=>d.type()==='prompt'?d.accept('Operations planning'):d.accept());
    await page.goto('http://127.0.0.1:'+server.address().port);
    await page.locator('#login:not(.hidden)').waitFor();
    await page.locator('#token').fill(env.WORKSPACE_TOKEN);
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await page.locator('#workspace:not(.hidden)').waitFor();
    await page.getByRole('button',{name:'Knowledge',exact:false}).click();
    await page.locator('#note-title').fill('Sewing reference');
    await page.locator('#note-body').fill('PPC baseline 1000');
    await page.getByRole('button',{name:'Save note'}).click();
    await page.locator('#notes-list').getByText('Sewing reference').waitFor();
    await page.locator('button[data-view="tasks"]').click();
    await page.locator('#task-title').fill('Publish daily report');
    await page.getByRole('button',{name:'+ Add task'}).click();
    await page.locator('#tasks-list').getByText('Publish daily report').waitFor();
    await page.locator('button[data-view="gadgets"]').click();
    await page.locator('#gadget-type').selectOption('document');
    await page.locator('#gadget-name').fill('Test document');
    await page.getByRole('button',{name:'Create template'}).click();
    await page.locator('#gadget-edit-form:not(.hidden)').waitFor();
    await page.locator('.g-document').fill('Persisted sample document');
    await page.getByRole('button',{name:'Save gadget'}).click();
    await page.getByText('Gadget saved.',{exact:true}).waitFor();
    await page.reload();await page.locator('#workspace:not(.hidden)').waitFor();
    await page.locator('button[data-view="gadgets"]').click();
    await page.locator('#gadget-list').getByText('Test document',{exact:false}).click();
    await page.waitForFunction(()=>document.querySelector('.g-document')?.value==='Persisted sample document');
    await page.locator('button[data-view="chat"]').click();
    await page.locator('#new-chat').click();
    await page.locator('#chat-title').getByText('Operations planning').waitFor();
    await page.locator('#prompt').fill('Help with sewing reference');
    await page.locator('#use-notes').check();
    await page.locator('#send').click();
    await page.getByText('Your sample project plan:',{exact:false}).waitFor();
    await page.getByText('Notes used: Sewing reference',{exact:true}).waitFor();
    await page.locator('#notebook-mode').check();
    await page.locator('#prompt').fill('What is 100 minus 80?');
    await page.locator('#send').click();
    await page.locator('#notebook-result:not(.hidden)').waitFor();
    const code=await page.locator('#notebook-code').inputValue();
    const reply=await fetch('http://127.0.0.1:'+server.address().port+'/api/notebook',{method:'POST',headers:{authorization:'Bearer '+code,'content-type':'application/json'},body:JSON.stringify({action:'reply',answer:'Twenty units'})});
    assert.equal(reply.status,200);
    await page.locator('#check-notebook').click();
    await page.getByText('[Colab] Twenty units',{exact:true}).waitFor();
    await page.locator('#notebook-mode').uncheck();
    await page.locator('button[data-view="documents"]').click();
    await page.locator('#document-file').setInputFiles({name:'Production.csv',mimeType:'text/csv',buffer:Buffer.from('Product,Plan,Actual\nA,100,75\nB,200,180')});
    await page.locator('#doc-parse').click();await page.locator('#import-preview').getByText('Sheet: Production.csv',{exact:false}).waitFor();
    await page.locator('#doc-save').click();await page.locator('#documents-list').getByText('Production.csv',{exact:false}).waitFor();
    await page.locator('#doc-search').fill('Product');await page.locator('#doc-search-form button').click();await page.locator('#doc-results strong').getByText('Production.csv · chunk 1',{exact:true}).waitFor();
    await page.locator('button[data-view="dashboard"]').click();
    await page.locator('#dashboard-plan').selectOption('1');await page.locator('#dashboard-actual').selectOption('2');await page.locator('#dashboard-calculate').click();
    assert.equal(await page.locator('#dash-gap').textContent(),'45');
    await page.locator('#dashboard-save').click();await page.getByText('Saved KPI gadget.',{exact:false}).waitFor();
    await page.locator('button[data-view="documents"]').click();
    await page.locator('#document-file').setInputFiles({name:'Workbook.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:sampleXlsx()});
    await page.locator('#doc-parse').click();await page.locator('#import-preview').getByText('600 | 550',{exact:false}).waitFor();
    await page.locator('#document-file').setInputFiles({name:'Large.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:largeXlsx()});
    await page.locator('#doc-parse').click();
    await page.locator('#import-preview').getByText('Plan | Actual',{exact:false}).waitFor();
    assert.match(await page.locator('#import-info').textContent(),/2 library part/);
    assert.match(await page.locator('#parse-feedback').textContent(),/Later rows/);
    await page.locator('#doc-save').click();
    await page.locator('#import-status').getByText('Import complete. 2 part',{exact:false}).waitFor();
    await page.locator('#first-row').fill('5001');await page.locator('#last-row').fill('5101');
    await page.locator('#apply-range').click();
    await page.locator('#parse-feedback').getByText('101 rows',{exact:false}).waitFor();
    await page.locator('#workbook-sheet').selectOption('1');
    await page.locator('#first-row').fill('20');await page.locator('#last-row').fill('20');
    await page.locator('#apply-range').click();
    await page.locator('#import-preview').getByText('850 | | 810',{exact:false}).waitFor();
    await page.locator('#document-file').setInputFiles({name:'Reference.pdf',mimeType:'application/pdf',buffer:samplePDF()});
    await page.locator('#doc-parse').click();await page.locator('#import-preview').getByText('Orbit PDF test',{exact:false}).waitFor();
    await page.locator('button[data-view="automation"]').click();await page.locator('#automation-run').click();await page.locator('#auto-history').getByText('recorded',{exact:true}).waitFor();
    await page.locator('button[data-view="settings"]').click();
    await page.locator("#issue-key").click();await page.locator("#owner-proof").fill(env.WORKSPACE_TOKEN);await page.locator("#confirm-key").click();
    await page.locator("#key-result:not(.hidden)").waitFor();assert.match(await page.locator("#key-value").inputValue(),/^Authorization: Bearer orbit_rw_/);
    await page.locator("#revoke-key").click();await page.locator("#owner-proof").fill(env.WORKSPACE_TOKEN);await page.locator("#confirm-key").click();
    await page.locator("#revoke-key.hidden").waitFor({state:"attached"});assert.equal(await page.locator("#key-value").inputValue(),"");
    await page.locator('button[data-view="settings"]').click();const download=page.waitForEvent('download');await page.locator('#backup-run').click();const file=await download;assert.match(file.suggestedFilename(),/orbit-backup/);
    await page.locator('button[data-view="home"]').click();
    await page.waitForFunction(()=>document.querySelector('#usage-count').textContent==='1/5');
    assert.equal(await page.locator('#note-count').textContent(),'1');
    assert.equal(await page.locator('#task-count').textContent(),'1');
    if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/desktop.png',fullPage:true});
    await page.setViewportSize({width:390,height:844});
    if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/mobile.png',fullPage:true});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
    // Verify the email snapshot on mobile before signing out.
    await page.evaluate(()=>location.hash='gpu/1798430400/3600/7200/7500/1/0/0/0/0');
    await page.locator('#gpu-report').getByText('Colab · Running at report time').waitFor();
    assert.equal(await page.locator('#gpu-report progress').count(),6);
    await page.evaluate(()=>location.hash='');
    await page.locator('#logout').click();await page.locator('#login:not(.hidden)').waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS: real Chromium login, notes, tasks, chat, note sources, usage dashboard, mobile width and logout (mock cloud bindings).');
  }finally{await browser.close();}
}finally{if(server)await new Promise(resolve=>server.close(resolve));db.close();}
