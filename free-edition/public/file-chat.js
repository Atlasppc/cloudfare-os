// Local workbook rules and calculations. No network or model access.
const clean=v=>String(v??'').trim().replace(/\s+/g,' ');
const norm=v=>clean(v).toLowerCase().replace(/[._:/()-]+/g,' ').replace(/\s+/g,' ').trim();
const fmt=n=>n.toLocaleString('en-IN',{maximumFractionDigits:4});
export const meetingFile=name=>/over[\s_-]*all[\s_-]*meeting/i.test(name);
const statusIndex=head=>{
  const i=head.findIndex(v=>norm(v)==='current status');
  return i<0?head.findIndex(v=>norm(v)==='status'):i;
};
const keys={
  buyer:/^buyer( no| number| name| code)?$/,order:/^(order|po|p o)( no| number| id| #)?$/,design:/^design( no| number| id| name)?$/,
  po:/^(po|p o|order) (qty|quantity)$/,cut:/^(cut|cutting) (qty|quantity)$/,sew:/^(sew|sewing|stitched) (qty|quantity)$/,
  check:/^(checked|checking|check|ck) (qty|quantity)$/,pack:/^(packed|pack|packing|pak) (qty|quantity)$/,
  ship:/^(ship|shipment|shipped) (qty|quantity)$/,
  cutBal:/^(cut|cutting) bal/,sewBal:/^(sew|sewing|stitched) (bal|blance)/,
  checkBal:/^(checked|checking|check|ck) bal/,packBal:/^(pack|packed|pak|packing) bal/,shipBal:/^(bal.* ship|ship.* bal)/
};
export const keyOf=v=>Object.keys(keys).find(k=>keys[k].test(norm(v)));
const coreDate=/^(pp meeting date|ex factory( date)?|shipment( date)?|ins(pection)? date|actual shipped date|goods ready date|cutting actual date|sew actual date|ck actual commit date|pack actual commit date)$/;
export function headerRow(sheet){
  const i=sheet.rows.slice(0,100).findIndex(r=>statusIndex(r)>=0&&r.some(v=>keyOf(v)==='order'));
  return Math.max(0,i);
}
export function meetingRules(head){
  const field=statusIndex(head);
  if(field<0||!head.some(v=>keyOf(v)==='order'))throw Error('Choose the header row containing Current Status and Order No, or use custom rules.');
  const columns=[];
  head.forEach((v,i)=>{if(keyOf(v)||coreDate.test(norm(v)))columns.push(i);});
  return {field,value:'RUNNING',omit:false,totals:true,duplicates:true,columns};
}
function dateValue(s,is1904){
  if(!/^\d{5}(?:\.\d+)?$/.test(s))return s;
  return new Date((Math.floor(Number(s))-(is1904?24107:25569))*86400000).toISOString().slice(0,10);
}
export function filterTable(sheet,h,rules){
  const {columns,field,omit,value,totals,duplicates}=rules;
  const head=sheet.rows[h],width=sheet.rows.reduce((n,r)=>Math.max(n,r.length),0);
  if(!head||!columns.length||columns.some(i=>!Number.isInteger(i)||i<0||i>=width))throw Error('Select at least one valid column.');
  const allowed=String(value||'').split(',').map(v=>clean(v).toLowerCase()).filter(Boolean);
  if(field!==-1&&(!Number.isInteger(field)||field<0||field>=width||!allowed.length))throw Error('Choose a filter column and enter a value.');
  const labels=columns.map(i=>clean(head[i])||'Column '+(i+1));
  const dates=labels.map(v=>sheet.rowNumbers&&(/ date$/.test(norm(v))||coreDate.test(norm(v))));
  const rows=[labels],rowNumbers=[sheet.rowNumbers?.[h]??h+1],seen=new Set();
  const counts={skipped:0,totals:0,duplicates:0,blank:0};
  for(let i=h+1;i<sheet.rows.length;i++){
    const raw=sheet.rows[i];
    if(totals&&raw.some(v=>/^(?:(?:sub|grand|overall)\s*)?totals?\s*[:.-]?$/i.test(clean(v)))){counts.totals++;continue;}
    if(field!==-1&&allowed.includes(clean(raw[field]).toLowerCase())===omit){counts.skipped++;continue;}
    const row=columns.map((j,k)=>dates[k]?dateValue(clean(raw[j]),sheet.date1904):clean(raw[j]));
    if(!row.some(Boolean)){counts.blank++;continue;}
    // Compare the complete original row so different sizes and colours survive projection.
    if(duplicates){
      const key=JSON.stringify(raw);
      if(seen.has(key)){counts.duplicates++;continue;}
      seen.add(key);
    }
    rows.push(row);rowNumbers.push(sheet.rowNumbers?.[i]??i+1);
  }
  return {name:sheet.name,rows,rowNumbers,counts,running:field>=0&&/^(current )?status$/.test(norm(head[field]))&&!omit&&allowed.join()==='running'};
}
const line=row=>row.map(v=>clean(v).replaceAll('%','%25').replaceAll('|','%7C')).join(' | ');
const unescapeCell=s=>s.replaceAll('%7C','|').replaceAll('%25','%');
export function tableIndex(sheet){
  const header='Sheet: '+clean(sheet.name)+'\n'+line(sheet.rows[0]),parts=[];
  let chunk=header,part=[],length=0;
  function flush(){
    if(chunk===header)return;
    if(part.length===60||length+chunk.length>60000){parts.push(part);part=[];length=0;}
    part.push(chunk);length+=chunk.length;chunk=header;
  }
  for(let i=1;i<sheet.rows.length;i++){
    const record='\n[Row '+sheet.rowNumbers[i]+'] '+line(sheet.rows[i]);
    if(header.length+record.length>1200)throw Error('Row '+sheet.rowNumbers[i]+' and its headings exceed 1,200 characters. Keep fewer fields to save. Local chat is still available.');
    if(chunk.length+record.length>1200)flush();
    chunk+=record;
  }
  flush();if(part.length)parts.push(part);
  return parts;
}
export const tablePreview=sheet=>'Sheet: '+sheet.name+'\n'+sheet.rows.map((row,i)=>(i?'[Row '+sheet.rowNumbers[i]+'] ':'')+line(row)).join('\n');
const calculations=[
  ['cut',/\bcut(?:ting)?\b/],['sew',/\b(?:sew(?:ing)?|stitched)\b/],['check',/\bcheck(?:ing|ed)?\b/],
  ['pack',/\b(?:pack(?:ing|ed)?|pak)\b/],['ship',/\bship(?:ped|ping|ment)?\b/],['po',/\b(?:po|order) (?:qty|quantity)\b/]
];
export function answerTable(sheet,query){
  const head=sheet.rows[0],types=head.map(keyOf),q=clean(query).toLowerCase().replace(/[?!]$/,'');
  const indexes=type=>types.flatMap((t,i)=>t===type?[i]:[]);
  const error=message=>({message,indices:[]});
  const filters=[];
  let rest=q.replace(/\b(?:po|order)\s+(?:qty|quantity)\b/g,' orderedqty ');
  rest=rest.replace(/\b(buyer|order|po|design)\b\s*(?:(?:number|no\.?|id)\s+)?[=:#-]?\s*("[^"]+"|[\p{L}\p{M}\p{N}_./-]+)/gu,(all,k,s)=>{
    if(/^(?:and|for|wise|qty|quantity|balance|details|number|no|is|summary)$/.test(s))return all;
    filters.push([k==='po'?'order':k,s.replaceAll('"','')]);return ' ';
  });
  if(!filters.length)rest=rest.replace(/\bfor\s+(\d{4,})\b/,(match,value)=>{filters.push(['order',value]);return ' ';});
  if(/^[\w./-]+$/.test(q)&&/\d/.test(q)) {filters.push(['order',q]);rest='';}
  if(/\b(running)\b/.test(rest)&&!sheet.running)return error('Apply the RUNNING filter before asking about running orders.');
  const unsupported=rest.replace(/\b(?:what|which|is|the|how|many|much|are|there|do|we|have|my|please|tell|me|give|show|list|get|find|for|of|in|on|this|all|and|with|by|running|total|totals|sum|count|rows?|orders?|details?|summary|balance|balances|bal|pending|remaining|less|blance|qty|quantities|quantity|orderedqty|production|cut|cutting|sewing|sew|stitched|check|checking|checked|pack|packing|packed|pak|ship|shipped|shipping|shipment|date|dates|ex|factory|inspection)\b/g,'').replace(/[,\s.]/g,'');
  if(unsupported)return error('Try “Total sewing balance for buyer 55UK”, “Order 12019” or “How many orders?”. For other conditions, apply a file rule first.');
  let indices=Array.from({length:sheet.rows.length-1},(_,i)=>i+1);
  for(const [key,value] of filters){
    const cols=indexes(key);
    if(!cols.length)return error('Include the '+key+' column in your file rules.');
    indices=indices.filter(i=>cols.some(j=>clean(sheet.rows[i][j]).toLowerCase()===value));
  }
  if(!indices.length)return error('No matching rows in this selection.');
  const order=types.indexOf('order'),n=order<0?0:new Set(indices.map(i=>clean(sheet.rows[i][order])).filter(Boolean)).size;
  const summary=fmt(indices.length)+' row'+(indices.length===1?'':'s')+(n?' · '+fmt(n)+' distinct order'+(n===1?'':'s'):'');
  if(/\b(count|how many)\b/.test(q))return {message:summary,indices};
  const balance=/\b(bal|balances?|pending|remaining|less|blance)\b/.test(rest);
  const metrics=calculations.filter(([k,re])=>re.test(rest)||(k==='po'&&rest.includes('orderedqty'))).map(([k])=>k+(balance&&k!=='po'?'Bal':''));
  if(/\b(pending|remaining|less)\b/.test(rest)){
    const stages=metrics.map(k=>k.replace(/Bal$/,''));
    if(!stages.length||stages.includes('po'))return error('Name a stage, for example “Sewing pending for order 12019”.');
    const po=types.indexOf('po'),lines=[];
    const numeric=v=>/^-?(?:\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.\d+)?$/.test(clean(v))?Number(clean(v).replaceAll(',','')):NaN;
    for(const k of stages){
      const j=types.indexOf(k);
      if(po<0||j<0)return error('Include both PO quantity and the completed quantity for that stage.');
      let sum=0,skipped=0;
      for(const i of indices){
        const planned=numeric(sheet.rows[i][po]),done=numeric(sheet.rows[i][j]);
        if(!(planned>=0&&planned<=1e12&&done>=0&&done<=1e12)){skipped++;continue;}
        sum+=Math.max(0,planned-done);
      }
      lines.push(head[j]+' pending · '+(skipped===indices.length?'no valid pairs':fmt(sum))+(skipped?' ('+fmt(skipped)+' rows skipped)':''));
    }
    return {message:lines.join('\n'),summary,indices};
  }
  const needDate=/\b(date|dates|factory|inspection)\b/.test(rest);
  const cols=needDate?head.flatMap((v,i)=>coreDate.test(norm(v))?[i]:[]):metrics.length?metrics.flatMap(indexes):types.flatMap((k,i)=>k&&!['buyer','order','design'].includes(k)&&(!balance||k.endsWith('Bal'))?[i]:[]);
  if(needDate){
    if(!cols.length)return error('Include date columns in your file rules.');
    return {message:cols.map(j=>{const dates=[...new Set(indices.map(i=>sheet.rows[i][j]).filter(Boolean))];return head[j]+' · '+(dates.length>4?dates.length+' dates, see table':dates.join(', ')||'missing');}).join('\n'),indices};
  }
  if(metrics.some(k=>!indexes(k).length)||(!cols.length&&balance))return error('The requested quantity or balance is missing. Check the selected columns.');
  const lines=cols.map(j=>{
    let sum=0,missing=0;
    for(const i of indices){
      const v=clean(sheet.rows[i][j]);
      if(!/^-?(?:\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.\d+)?$/.test(v)||Math.abs(Number(v.replaceAll(',','')))>1e12){missing++;continue;}
      sum+=Number(v.replaceAll(',',''));
    }
    return head[j]+' · '+(missing===indices.length?'no numeric values':fmt(sum)+(missing?' ('+missing+' skipped)':''));
  });
  return {message:lines.length?lines.join('\n'):summary,summary,indices};
}

export function restoreTable(chunks){
  const sheet={name:'',rows:[],rowNumbers:[0]};
  let schema;
  for(const chunk of chunks){
    const [name,labels,...records]=chunk.split('\n');
    if(!name.startsWith('Sheet: ')||!labels||!records.length)throw Error('Use a spreadsheet saved with file rules.');
    if(!schema){schema=name+'\n'+labels;sheet.name=name.slice(7);sheet.rows.push(labels.split(' | ').map(unescapeCell));}
    if(schema!==name+'\n'+labels)throw Error('The saved headers differ. Reopen the original workbook.');
    for(const line of records){
      const match=line.match(/^\[Row (\d+)\] (.*)$/);
      if(!match||Number(match[1])<=sheet.rowNumbers.at(-1))throw Error('Incomplete saved rows. Reopen the original workbook.');
      const row=match[2].split(' | ');
      if(row.at(-1).endsWith(' |')){row[row.length-1]=row.at(-1).slice(0,-2);row.push('');}
      if(row.length!==sheet.rows[0].length)throw Error('Missing saved fields. Reopen the original workbook.');
      sheet.rowNumbers.push(Number(match[1]));sheet.rows.push(row.map(unescapeCell));
    }
  }
  return sheet;
}
