import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groundedTable,missing,passages,groupFiles} from '../public/grounding.js';
const sheet={running:true,rows:[['Buyer No','Order No','PO QTY','SEW BLANCE QTY','PACKED BAL QTY'],['55UK','12019','50','-10','-12'],['39','120190','40','-5','-8']]};
test('RAG follow-ups reuse a specific buyer or order until a replacement or reset',()=>{
  const first=groundedTable(sheet,'What is the sewing balance for buyer 55UK?');
  assert.match(first.message,/-10/);
  const packing=groundedTable(sheet,'What about packing?',first.query);
  assert.match(packing.message,/-12/);assert.deepEqual(packing.indices,[1]);
  assert.match(groundedTable(sheet,'And buyer 39?',packing.query).message,/-8/);
  assert.match(groundedTable(sheet,'Packing balance for all orders',packing.query).message,/-20/);
  assert.deepEqual(groundedTable(sheet,'And packing?', 'Sewing balance for order 12019').indices,[1]);
  for(const q of ['Buyer 999','Order 1201','How much is the electricity bill?','Total cutting balance','What is the temperature?']){
    assert.equal(groundedTable(sheet,q,first.query).message,missing);
  }
});
test('only one passage with complete query evidence qualifies',()=>{
  assert.equal(passages(['Order 12019 is on hold.','Order 120190 needs packing.'],'Packing order 12019').length,0);
  assert.equal(passages(['Order 12019 needs packing.'],'Packing order 12019')[0].number,1);
  assert.equal(passages(['A. B.'],'the').length,0);
});
test('missing and incomplete parts cannot become a full table',()=>{
  const parts=[1,2].map(n=>({ready:1,title:'Sheet · 0123456789abR · '+n+' of 2'}));
  assert.equal(groupFiles(parts.slice(1))[0].complete,false);
  assert.equal(groupFiles([...parts,parts[0]])[0].complete,false);
  assert.equal(groupFiles(parts.reverse())[0].parts[0].number,1);
  assert.equal(groupFiles(parts)[0].running,true);
});
