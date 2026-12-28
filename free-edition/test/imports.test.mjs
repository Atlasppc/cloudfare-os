import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseCSV,splitDocument,summarizeColumns} from '../public/imports.js';
test('CSV parser handles quotes, CRLF, newlines and escaped quotes',()=>{
  assert.deepEqual(parseCSV('Name,Plan,Actual\r\n"A, B",100,80\r\n"Line\nwith ""quote""",200,210'),[['Name','Plan','Actual'],['A, B','100','80'],['Line\nwith "quote"','200','210']]);
  assert.throws(()=>parseCSV('"open'),/unterminated/);
});
test('document split is bounded and preserves unicode',()=>{
  const input=('தமிழ் 🧵 ').repeat(1500);
  const chunks=splitDocument(input);assert.ok(chunks.every(x=>x.length<=1200));assert.ok(chunks.length<=60);
  assert.ok(chunks.every(x=>!/[\uD800-\uDBFF]$/.test(x)));
  assert.throws(()=>splitDocument('a'.repeat(60001)),/60,000/);
});
test('production calculation excludes blank or invalid pairs',()=>{
  const r=summarizeColumns([['Plan','Actual'],['1,200','900'],['100','150'],['','3'],['bad','10']],0,1);
  assert.deepEqual(r,{plan:1300,actual:1050,gap:250,percent:1050/1300*100,count:2,skipped:2});
});
