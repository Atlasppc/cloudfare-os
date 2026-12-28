import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('deploy config includes only ordinary free-plan bindings',()=>{
  const c=JSON.parse(read('wrangler.jsonc'));
  assert.equal(c.main,'src/worker.mjs');
  assert.equal(c.assets.binding,'ASSETS');
  assert.deepEqual(c.assets.run_worker_first,['/api','/api/*','/mcp']);
  assert.equal(c.d1_databases.length,1);assert.equal(c.d1_databases[0].binding,'DB');
  assert.equal(c.ai.binding,'AI');
  for(const k of ['worker_loaders','durable_objects','containers','r2_buckets','kv_namespaces','services','queues'])assert.equal(k in c,false,k);
  assert.equal(c.vars.DAILY_AI_CALLS,'5');
  assert.equal(c.preview_urls,false);
});
test('frontend script and stylesheet paths exist and API dispatch is same origin',()=>{
  const html=read('public/index.html'),js=read('public/app.js')+read('public/gadgets.js');
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
  assert.equal(new Set(ids).size,ids.length);
  for(const match of js.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(match[1]),match[1]);
  for(const p of ['style.css','app.js','gadgets.js','_headers'])assert.ok(readdirSync(new URL('../public/',import.meta.url)).includes(p));
  assert.ok(!js.includes('.innerHTML'));assert.ok(!js.includes('eval('));
  assert.match(read('public/app.js'),/fetch\('\/api'\+path/);
});
