import test from 'node:test';
import assert from 'node:assert/strict';
import {filterTable,meetingRules,headerRow,answerTable,tableIndex,restoreTable} from '../public/file-chat.js';
const head=['Current Status','Buyer No','Order No','Design Name','PO QTY','STITCHED QTY','SEW BLANCE QTY','Remarks','STATUS','EX FACTORY'];
const a=['RUNNING','55UK','12019','Leaf | Vine','100','60','-40','private','closed','46023'];
const b=['running','55UK','12019','Leaf | Vine','200','210','10','private','closed','46023'];
const sheet={name:'Sheet1',rows:[['Banner'],head,a,a,b,['closed','39','9','x','200','0','-200','confidential','RUNNING'],['RUNNING','Grand total','x'],['RUNNING','39','120190','Tree','234','','-234']],rowNumbers:[1,2,5,6,9,17,18,22]};
const t=filterTable(sheet,headerRow(sheet),meetingRules(head));
test('meeting rules use current status, remove exact repeats before projection and retain original source positions',()=>{
  assert.deepEqual(t.rowNumbers,[2,5,9,22]);
  assert.deepEqual(t.counts,{skipped:1,duplicates:1,totals:1,blank:0});
  assert.equal(t.rows[1].at(-1),'2026-01-01');
  assert.throws(()=>meetingRules(['Order No']),/Current Status/);
  assert.doesNotMatch(JSON.stringify(t.rows),/private|confidential|Remarks|closed/);
  const same=[...a];same[7]='different size';
  assert.equal(filterTable({name:'p',rows:[head,a,same]},0,meetingRules(head)).rows.length,3);
});
test('source filters and sign conventions keep missing data and near-match order numbers out of totals',()=>{
  assert.equal(answerTable(t,'Total sewing balance for buyer 55UK').message,'SEW BLANCE QTY · -30');
  assert.equal(answerTable(t,'Total PO qty for order 12019').message,'PO QTY · 300');
  assert.equal(answerTable(t,'Sewing pending for PO 12019').message,'STITCHED QTY pending · 40');
  assert.match(answerTable(t,'Sewing pending').message,/1 rows skipped/);
  assert.equal(answerTable(t,'How many running orders?').message,'3 rows · 2 distinct orders');
  assert.deepEqual(answerTable(t,'Order 1201').indices,[]);
  assert.deepEqual(answerTable(t,'Order 12019 buyer 39').indices,[]);
  assert.deepEqual(answerTable(t,'Total sewing balance before June').indices,[]);
  assert.equal(answerTable(t,'Packing balance').indices.length,0);
});
test('filtered rows remain complete through bounded library parts with a heading on each chunk',()=>{
  const data={name:'test',rows:[head,...Array.from({length:2400},(_,i)=>[i,' ','10','%7C | x','20','','','0','',''])],rowNumbers:Array.from({length:2401},(_,i)=>i+1)};
  const parts=tableIndex(data);assert.ok(parts.length>1);
  for(const part of parts){
    assert.ok(part.length<=60&&part.join('').length<=60000);
    for(const chunk of part)assert.ok(chunk.length<=1200&&chunk.startsWith('Sheet: test\nCurrent Status'));
  }
  const result=restoreTable(parts.flat().map(x=>x.trim()));
  assert.equal(result.rows.length,2401);assert.equal(result.rows[117][3],'%7C | x');
  assert.equal(result.rows[2400].length,10);
  assert.throws(()=>restoreTable([parts[0][0],parts[0][0]]),/Incomplete/);
});
