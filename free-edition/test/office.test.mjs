import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker,{passwordVerifier} from '../src/office-worker.mjs';
const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../migrations/0004_office_rbac.sql',import.meta.url),'utf8'));
const adapt=(sql,args=[])=>({bind(...a){return adapt(sql,a)},async first(){return db.prepare(sql).get(...args)??null},async all(){return {results:db.prepare(sql).all(...args)}},async run(){const r=db.prepare(sql).run(...args);return {meta:{changes:Number(r.changes)}}}});
const env={DB:{prepare:adapt,async batch(a){db.exec('BEGIN');try{const x=[];for(const s of a)x.push(await s.run());db.exec('COMMIT');return x;}catch(e){db.exec('ROLLBACK');throw e;}}},OFFICE_PASSWORD_PEPPER:'x'.repeat(50),DAILY_AI_CALLS:'5',ASSETS:{fetch(){return new Response('asset');}}};
const origin='https://office.example',salt='a'.repeat(22),proof='b'.repeat(43),fresh='c'.repeat(22),freshProof='d'.repeat(43);
const call=async(path,payload,session='',method=payload===undefined?'GET':'POST',host=origin)=>{
  const res=await worker.fetch(new Request(origin+path,{method,headers:{origin:host,'content-type':'application/json',...(session?{cookie:session}:{}),'cf-connecting-ip':'192.0.2.1'},...(payload===undefined?{}:{body:JSON.stringify(payload)})}),env);
  const data=res.headers.get('Content-Type')?.includes('json')?await res.json():await res.text();return {status:res.status,data,cookie:res.headers.get('set-cookie')?.split(';')[0],headers:res.headers};
};
async function seed(){db.prepare('INSERT INTO office_users VALUES(?,?,?,?,?,?,?,?,?)').run('root','atlasadmin','Administrator','admin',salt,await passwordVerifier(env,'atlasadmin',salt,proof),1,0,new Date().toISOString());}
test('guest denied staff APIs and legacy token; no unpublished results, cross-origin rejected',async()=>{
  assert.equal((await call('/api/office/upload',{})).status,401);
  assert.equal((await call('/api/rag/sources')).status,401);
  assert.equal((await call('/api/admin/overview')).status,401);
  assert.equal((await call('/api/login',{token:'shared'})).status,400);
  assert.equal((await call('/api/guest/chat',{question:'shipment'})).data.evidence.length,0);
  assert.equal((await call('/api/guest/chat',{question:'shipment'},'','POST','https://evil.example')).status,403);
});
test('individual login, temporary password change, attribution, guest publication, revocation and audit',async()=>{
  await seed();
  const bad=await call('/api/login',{username:'atlasadmin',proof:'z'.repeat(43)});assert.equal(bad.status,401);
  const admin=await call('/api/login',{username:'atlasadmin',proof});assert.equal(admin.status,200);assert.match(admin.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Strict/);
  const a=admin.cookie;assert.equal((await call('/api/admin/create',{username:'staff1',display_name:'Staff One',role:'user',salt,proof},a)).status,201);
  const staff=await call('/api/login',{username:'staff1',proof});assert.equal(staff.data.user.must_change,true);
  const s=staff.cookie;assert.equal((await call('/api/rag/sources',undefined,s)).status,403);
  assert.equal((await call('/api/auth/change',{oldProof:proof,salt:fresh,proof:freshProof},s)).status,200);
  assert.equal((await call('/api/admin/overview',undefined,s)).status,403);
  const payload={title:'Public test',kind:'text',chunks:['Shipment date: 8 January.'],uploader:'forged'};
  const uploaded=await call('/api/office/upload',payload,s);assert.equal(uploaded.status,201);assert.equal(uploaded.data.uploader,'staff1');
  const id=uploaded.data.id;
  assert.equal((await call('/api/rag/sources',undefined,a)).data.documents[0].uploader,'staff1');
  assert.equal((await call('/api/documents/'+id)).status,401);
  assert.equal((await call('/api/guest/chat',{question:'shipment'})).data.evidence.length,0);
  assert.equal((await call('/api/admin/publish',{id,published:true,confirm:true},s)).status,403);
  assert.equal((await call('/api/admin/publish',{id,published:true},a)).status,400);
  assert.equal((await call('/api/admin/publish',{id,published:true,confirm:true},a)).status,200);
  const guest=await call('/api/guest/chat',{question:'shipment'});assert.equal(guest.status,200);assert.equal(guest.data.evidence[0].text,'Shipment date: 8 January.');assert.equal(guest.data.evidence[0].uploader,undefined);
  assert.equal((await call('/api/office/delete',{id},s)).status,403);
  assert.equal((await call('/api/admin/publish',{id,published:false},a)).status,200);
  assert.equal((await call('/api/guest/chat',{question:'shipment'})).data.evidence.length,0);
  const overview=await call('/api/admin/overview',undefined,a);assert.equal(overview.status,200);assert.equal(overview.data.users[0].verifier,undefined);
  assert.ok(overview.data.audit.some(x=>x.actor==='staff1'&&x.action==='upload'));
  assert.equal((await call('/api/admin/status',{id:staff.data.user.id,active:false},a)).status,200);
  assert.equal((await call('/api/rag/sources',undefined,s)).status,401);
  assert.equal((await call('/api/login',{username:'staff1',proof:freshProof})).status,401);
  assert.equal((await call('/api/office/delete',{id},a)).status,200);
  const audit=(await call('/api/admin/overview',undefined,a)).data.audit;assert.ok(audit.some(x=>x.action==='delete'));assert.ok(audit.some(x=>x.action==='upload'));
  assert.equal((await call('/api/logout',{},a)).status,200);assert.equal((await call('/api/admin/overview',undefined,a)).status,401);
});
test('Office UI is branded and legacy pages blocked',async()=>{
 const html=await call('/rag');assert.match(html.data,/AtlasPPC.RAG/);assert.match(html.data,/id="username"/);assert.doesNotMatch(html.data,/Workspace access token/);
 const script=await call('/office-rag.js');assert.equal(script.status,200);assert.match(script.data,/600000/);
 assert.equal((await call('/mcp')).status,404);assert.equal((await call('/studio.html')).status,404);
 assert.equal((await call('/analytics.js')).status,200);
});
