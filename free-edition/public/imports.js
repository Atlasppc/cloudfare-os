// Client-side parsers. Files never enter Worker memory; only bounded extracted text is sent.
export const FILE_LIMIT=8*1024*1024;
export const fileLimit=name=>/\.xlsx$/i.test(name)?32*1024*1024:FILE_LIMIT;
export const CHAR_LIMIT=60000;
const MAX_ROWS=5000,MAX_COLS=60;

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
export function readWorkbook(buffer,range,configure=()=>{}){
  if(buffer.byteLength>32*1024*1024)throw Error('XLSX exceeds 32 MB.');
  return new Promise((resolve,reject)=>{
    const worker=new Worker('/workbook.js');
    const finish=(error,value)=>{clearTimeout(timer);worker.terminate();if(error)reject(Error(error));else resolve(value);};
    const timer=setTimeout(()=>finish('Workbook timed out. Select one smaller worksheet.'),90000);
    worker.onerror=()=>finish('Workbook reader failed. Reload the app and try a smaller sheet.');
    worker.onmessage=({data})=>{
      if(data.settings){configure(data.settings);return;}
      finish(data.error,data.result);
    };
    worker.postMessage({buffer,range},[buffer]);
  });
}
export async function parseXlsx(buffer){return (await readWorkbook(buffer)).sheets;}
export function documentParts(text){
  const parts=[];let data=text.trim();
  while(data.length>CHAR_LIMIT){
    let end=data.lastIndexOf('\n',54000);
    if(end<24000)end=54000;
    if(/[\uD800-\uDBFF]/.test(data[end-1]))end--;
    parts.push(data.slice(0,end).trim());data=data.slice(end).trimStart();
  }
  if(data)parts.push(data);
  return parts;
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
export async function parseFile(file,range,configure){
  if(!file||file.size>fileLimit(file.name))throw Error('Choose an XLSX up to 32 MB or another file up to 8 MB.');
  const ext=file.name.toLowerCase().split('.').pop(),title=file.name.slice(0,120);
  if(['txt','md','csv','tsv','json'].includes(ext)){
    const text=await file.text();if(ext==='csv'||ext==='tsv'){const sheets=[{name:title,rows:parseCSV(text,ext==='tsv'?'\t':',')}];return {title,kind:'csv',text:tableText(sheets),sheets};}
    return {title,kind:'text',text,sheets:[]};
  }
  if(ext==='xlsx'){const result=await readWorkbook(await file.arrayBuffer(),range,configure);return {title,kind:'xlsx',text:tableText(result.sheets),...result};}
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
