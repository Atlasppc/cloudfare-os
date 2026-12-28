// Client-side parsers. Files never enter Worker memory; only bounded extracted text is sent.
export const FILE_LIMIT=8*1024*1024;
export const CHAR_LIMIT=60000;
const MAX_ROWS=5000,MAX_COLS=60;
const decode=b=>new TextDecoder().decode(b);
export function parseCSV(s,delimiter=','){
  const result=[];let row=[],field='',quoted=false;
  const pushField=()=>{if(row.length>=MAX_COLS)throw Error('More than 60 columns. Split the file.');row.push(field.slice(0,1000));field='';};
  const pushRow=()=>{pushField();if(result.length>=MAX_ROWS)throw Error('More than 5,000 rows. Split the file.');result.push(row);row=[];};
  s=s.replace(/^\uFEFF/,'');
  for(let i=0;i<s.length;i++){
    const ch=s[i];if(quoted){if(ch==='"'&&s[i+1]==='"'){field+='"';i++;}else if(ch==='"')quoted=false;else field+=ch;}
    else if(ch==='"'&&field==='')quoted=true;
    else if(ch===delimiter)pushField();
    else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&s[i+1]==='\n')i++;pushRow();}
    else field+=ch;
    if(field.length>100000)throw Error('An individual cell is too large.');
  }
  if(quoted)throw Error('CSV has an unterminated quoted field.');
  if(field||row.length)pushRow();
  return result.filter(r=>r.some(c=>String(c).trim()));
}
export function splitDocument(text){
  // Iterate Unicode code points so no surrogate pair is cut. Keep each chunk below 1,200 UTF-16 units.
  let remaining=String(text).replace(/\u0000/g,'').trim();if(!remaining)throw Error('No extractable text found.');
  if(remaining.length>CHAR_LIMIT)throw Error('Extracted text exceeds 60,000 characters. Split the file.');
  const chunks=[];while(remaining.length){
    let end=Math.min(1100,remaining.length);
    if(end<remaining.length){const nl=remaining.lastIndexOf('\n',end),sp=remaining.lastIndexOf(' ',end);const at=Math.max(nl,sp);if(at>=700)end=at+1;if(/[\uD800-\uDBFF]/.test(remaining[end-1]))end--;}
    const chunk=remaining.slice(0,end).trim();if(chunk)chunks.push(chunk);
    remaining=remaining.slice(end).trimStart();
  }
  if(chunks.length>60)throw Error('Too many text chunks. Split the file.');return chunks;
}
function tableText(sheets){return sheets.map(s=>'Sheet: '+s.name+'\n'+s.rows.map(r=>r.map(v=>String(v).replace(/\r?\n/g,' ')).join(' | ')).join('\n')).join('\n\n');}
const xml=s=>{if(/<!DOCTYPE|<!ENTITY/i.test(s))throw Error('Unsupported XML declaration.');const doc=new DOMParser().parseFromString(s,'application/xml');if(doc.getElementsByTagName('parsererror').length)throw Error('Invalid spreadsheet XML.');return doc;};
const tags=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
function colIndex(ref){const letters=(ref||'').match(/^[A-Z]+/i)?.[0]||'';let n=0;for(const c of letters.toUpperCase())n=n*26+c.charCodeAt(0)-64;return n-1;}
async function zipEntries(buffer){
  // Read central directory; reject ZIP64/encryption, excessive expansion, unsafe paths.
  const bytes=new Uint8Array(buffer),v=new DataView(buffer);let end=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(v.getUint32(i,true)===0x06054b50){end=i;break;}
  if(end<0)throw Error('Invalid XLSX archive.');const count=v.getUint16(end+10,true),start=v.getUint32(end+16,true);
  if(count>1500||start>=bytes.length||v.getUint16(end+4,true)!==0||v.getUint16(end+6,true)!==0)throw Error('Unsupported archive.');
  const index=new Map();let cursor=start,total=0;
  for(let i=0;i<count;i++){
    if(cursor+46>bytes.length||v.getUint32(cursor,true)!==0x02014b50)throw Error('Corrupt workbook archive.');
    const flags=v.getUint16(cursor+8,true),method=v.getUint16(cursor+10,true),size=v.getUint32(cursor+20,true),expanded=v.getUint32(cursor+24,true),n=v.getUint16(cursor+28,true),extra=v.getUint16(cursor+30,true),comment=v.getUint16(cursor+32,true),offset=v.getUint32(cursor+42,true);
    const name=decode(bytes.subarray(cursor+46,cursor+46+n));cursor+=46+n+extra+comment;total+=expanded;
    if((flags&1)||total>32*1024*1024||expanded>12*1024*1024||name.startsWith('/')||name.includes('..')||offset+30>bytes.length)throw Error('Workbook archive exceeds safe limits.');
    if(index.has(name))throw Error('Duplicate workbook entry.');index.set(name,{method,size,expanded,offset});
  }
  return {names:[...index.keys()],async read(name){
    const item=index.get(name);if(!item)return '';
    const {method,size,expanded,offset}=item;
    if(v.getUint32(offset,true)!==0x04034b50)throw Error('Invalid local workbook entry.');
    const pos=offset+30+v.getUint16(offset+26,true)+v.getUint16(offset+28,true);
    if(pos+size>bytes.length)throw Error('Truncated archive.');
    const data=bytes.subarray(pos,pos+size);if(method===0){if(data.length!==expanded)throw Error('Invalid entry length.');return decode(data);}
    if(method!==8)throw Error('Unsupported compression format.');
    const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const parts=[];let length=0;try{while(true){const {done,value}=await stream.read();if(done)break;length+=value.length;if(length>expanded||length>12*1024*1024)throw Error('Unsafe archive expansion.');parts.push(value);}}finally{await stream.cancel().catch(()=>{});}
    if(length!==expanded)throw Error('Unexpected archive size.');const out=new Uint8Array(length);let p=0;for(const item of parts){out.set(item,p);p+=item.length;}return decode(out);
  }};
}
export async function parseXlsx(buffer){
  const zip=await zipEntries(buffer);
  const work=xml(await zip.read('xl/workbook.xml')),rel=xml(await zip.read('xl/_rels/workbook.xml.rels'));
  const relationships=new Map(tags(rel,'Relationship').filter(x=>x.getAttribute('TargetMode')!=='External').map(x=>[x.getAttribute('Id'),x.getAttribute('Target')]));
  const sharedRaw=await zip.read('xl/sharedStrings.xml'),shared=sharedRaw?tags(xml(sharedRaw),'si').map(x=>tags(x,'t').map(t=>t.textContent).join('')):[];
  const sheets=[];let count=0;
  for(const sheet of tags(work,'sheet').slice(0,20)){
    const rid=sheet.getAttribute('r:id')||sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id'),target=relationships.get(rid);
    if(!target)continue;const path=target.startsWith('/')?target.slice(1):'xl/'+target;if(!/^xl\/worksheets\/[^/]+\.xml$/.test(path))continue;
    const data=xml(await zip.read(path)),rows=[];
    for(const r of tags(data,'row')){
      const values=[];for(const c of tags(r,'c')){
        const index=colIndex(c.getAttribute('r'));if(index<0||index>=MAX_COLS)continue;
        let val=tags(c,'v')[0]?.textContent||'';const type=c.getAttribute('t');
        if(type==='s')val=shared[Number(val)]??'';else if(type==='inlineStr')val=tags(c,'t').map(x=>x.textContent).join('');
        // Cached formula results only. No macro or formula execution; raw numeric dates.
        values[index]=String(val).slice(0,1000);
      }
      const row=Array.from({length:values.length},(_,i)=>values[i]??'');
      if(row.some(x=>x.trim())){if(++count>MAX_ROWS)throw Error('More than 5,000 nonempty rows. Split the workbook.');rows.push(row);}
    }
    if(rows.length)sheets.push({name:(sheet.getAttribute('name')||'Sheet').slice(0,80),rows});
  }
  if(!sheets.length)throw Error('No supported worksheet data found.');
  return sheets;
}
export async function parsePDF(buffer){
  const pdfjs=await import('/vendor/pdf/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc='/vendor/pdf/pdf.worker.mjs';
  const job=pdfjs.getDocument({data:new Uint8Array(buffer),isEvalSupported:false,useWasm:false,disableFontFace:true,cMapUrl:'/vendor/pdf/cmaps/',cMapPacked:true,standardFontDataUrl:'/vendor/pdf/standard_fonts/'});
  const pdf=await job.promise;try{
    if(pdf.numPages>100)throw Error('PDF exceeds 100 pages. Split it first.');
    const out=[];let len=0;
    for(let n=1;n<=pdf.numPages;n++){
      const page=await pdf.getPage(n),content=await page.getTextContent();
      const text=content.items.map(x=>typeof x.str==='string'?x.str+(x.hasEOL?'\n':' '):'').join('').trim();
      if(text){const t='Page '+n+'\n'+text;len+=t.length;if(len>CHAR_LIMIT)throw Error('PDF exceeds 60,000 extracted characters. Split it first.');out.push(t);}
      page.cleanup();
    }
    if(!out.length)throw Error('No selectable text. Scanned PDFs need OCR before import.');return out.join('\n\n');
  }finally{await job.destroy();}
}
export async function parseFile(file){
  if(!file||file.size>FILE_LIMIT)throw Error('Choose a file up to 8 MB.');
  const ext=file.name.toLowerCase().split('.').pop(),title=file.name.slice(0,120);
  if(['txt','md','csv','tsv','json'].includes(ext)){
    const text=await file.text();if(ext==='csv'||ext==='tsv'){const sheets=[{name:title,rows:parseCSV(text,ext==='tsv'?'\t':',')}];return {title,kind:'csv',text:tableText(sheets),sheets};}
    return {title,kind:'text',text,sheets:[]};
  }
  if(ext==='xlsx'){const sheets=await parseXlsx(await file.arrayBuffer());return {title,kind:'xlsx',text:tableText(sheets),sheets};}
  if(ext==='pdf')return {title,kind:'pdf',text:await parsePDF(await file.arrayBuffer()),sheets:[]};
  throw Error('Supported: TXT, MD, JSON, CSV, TSV, XLSX and text PDF. Convert old XLS or scanned files first.');
}
export function summarizeColumns(rows,planIndex,actualIndex){
  const number=v=>{const s=String(v??'').replace(/,/g,'').trim();if(!/^-?(?:\d+\.?\d*|\.\d+)$/.test(s))return null;const x=Number(s);return Number.isFinite(x)&&x>=0?x:null;};
  let plan=0,actual=0,count=0,skipped=0;
  for(const row of rows.slice(1)){const p=number(row[planIndex]),a=number(row[actualIndex]);if(p===null||a===null){skipped++;continue;}plan+=p;actual+=a;count++;}
  if(!count||plan>1e12||actual>1e12)throw Error('No valid numeric row pairs, or total is too large.');
  return {plan,actual,gap:plan-actual,percent:plan?actual/plan*100:null,count,skipped};
}
