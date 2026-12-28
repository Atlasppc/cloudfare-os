// Bundled locally. Unzip only requested XML members, on a dedicated browser thread.
import {SaxesParser} from 'saxes';
const MB=1024*1024;
function reject(message){throw Error(message);}
function directory(buffer){
  const v=new DataView(buffer),bytes=new Uint8Array(buffer),size=bytes.length;
  const u16=p=>v.getUint16(p,true),u32=p=>v.getUint32(p,true);
  let end=size-22;
  while(end>=Math.max(0,size-65557)&&(u32(end)!==0x06054b50||end+22+u16(end+20)!==size))end--;
  if(end<Math.max(0,size-65557))reject('Invalid XLSX. Save the workbook as an unencrypted .xlsx in Excel.');
  const count=u16(end+10),start=u32(end+16);
  if(count>4096||u16(end+4)||u16(end+6)||u16(end+8)!==count||start+u32(end+12)!==end)reject('Unsupported ZIP64, multi-disk or oversized workbook directory.');
  const index=new Map(),decoder=new TextDecoder('utf-8',{fatal:true});
  let p=start;
  for(let i=0;i<count;i++){
    if(p+46>end||u32(p)!==0x02014b50)reject('Invalid XLSX directory.');
    const flags=u16(p+8),method=u16(p+10),packed=u32(p+20),raw=u32(p+24),len=u16(p+28),offset=u32(p+42);
    if(flags&1)reject('This workbook is encrypted. Save an unlocked copy first.');
    const name=decoder.decode(bytes.subarray(p+46,p+46+len));
    p+=46+len+u16(p+30)+u16(p+32);
    if(p>end||offset+30>start||!name||name.startsWith('/')||name.includes('\\')||name.includes('\0')||name.split('/').includes('..')||index.has(name))reject('Invalid or duplicate workbook entry.');
    index.set(name,{offset,packed,raw,method});
  }
  if(p!==end)reject('Incomplete workbook directory.');
  let remaining=200*MB;
  async function scan(path,limit,onOpen,onText=()=>{},onClose=()=>{}){
    const item=index.get(path);
    if(!item)reject('Missing workbook entry '+path);
    const {offset:o,packed,raw,method}=item;
    if(raw>limit*MB||raw>remaining)reject(path+' expands to '+Math.ceil(raw/MB)+' MB. Select a smaller sheet or export it as CSV.');
    remaining-=raw;
    const a=o+30+u16(o+26)+u16(o+28);
    if(u32(o)!==0x04034b50||(u16(o+6)&1)||u16(o+8)!==method||a+packed>start||
       decoder.decode(bytes.subarray(o+30,o+30+u16(o+26)))!==path)reject('Inconsistent workbook entry.');
    let stream=new Blob([bytes.subarray(a,a+packed)]).stream();
    if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));
    else if(method!==0)reject('Unsupported XLSX compression.');
    const reader=stream.getReader(),parser=new SaxesParser(),utf=new TextDecoder('utf-8',{fatal:true});
    let seen=0,depth=0;
    parser.on('doctype',()=>reject('XML document types are not supported.'));
    parser.on('opentag',t=>{if(++depth>96)reject('Workbook XML too deeply nested.');onOpen(t.name.split(':').pop(),t.attributes);});
    parser.on('closetag',t=>{depth--;onClose(t.name.split(':').pop());});
    parser.on('text',onText);parser.on('cdata',onText);
    try{
      while(true){
        const {done,value}=await reader.read();if(done)break;
        seen+=value.length;if(seen>raw)reject('Unsafe archive expansion.');
        parser.write(utf.decode(value,{stream:true}));
      }
      if(seen!==raw)reject('Truncated workbook entry.');
      parser.write(utf.decode()).close();
    }finally{await reader.cancel().catch(()=>{});}
  }
  return {scan,index};
}
function column(ref){
  let n=0;
  for(const c of ref.toUpperCase().match(/^[A-Z]+/)?.[0]||'')n=n*26+c.charCodeAt(0)-64;
  return n-1;
}
async function extract(buffer,range){
  const {scan,index}=directory(buffer),links=new Map(),tabs=[];
  await scan('xl/_rels/workbook.xml.rels',2,(tag,a)=>{
    if(tag!=='Relationship'||a.TargetMode==='External')return;
    const path=a.Target?.startsWith('/')?a.Target.slice(1):'xl/'+a.Target;
    if(/^xl\/worksheets\/[^/]+\.xml$/.test(path)&&index.has(path))links.set(a.Id,path);
  });
  let date1904=false;
  await scan('xl/workbook.xml',4,(tag,a)=>{
    if(tag==='workbookPr')date1904=['1','true'].includes(a.date1904);
    const path=links.get(a['r:id']);
    if(tag==='sheet'&&path)tabs.push({path,name:(a.name||'Sheet').slice(0,80),hidden:a.state==='hidden'||a.state==='veryHidden'});
  });
  if(!tabs.length)reject('No supported worksheet data found.');
  const visible=tabs.filter(x=>!x.hidden);
  const small=visible.length>0&&visible.length<=20&&visible.reduce((n,x)=>n+index.get(x.path).raw,0)<=12*MB;
  const sheet=range?.sheet??(small&&!range?.meeting?-1:Math.max(0,tabs.findIndex(x=>!x.hidden)));
  const from=range?.from??1,to=range?.to??(range?.meeting?10000:5000);
  if(![from,to,sheet].every(Number.isInteger)||sheet< -1||sheet>=tabs.length||from<1||to<from||to>1048576||to-from>=10000)reject('Select 1 to 10,000 consecutive Excel rows.');
  const selection=sheet===-1?visible:[tabs[sheet]];
  const settings={tabs:tabs.map(t=>t.name+(t.hidden?' (hidden)':'')),sheet,from,to};
  // Keep the chooser usable if a particular worksheet is too large or blank.
  self.postMessage({settings});
  const refs=new Map(),sheets=[];
  let cells=0,chars=0,more=false,rowsRead=0;
  for(const tab of selection){
    let r=0,row=null,col=-1,type='',part='',text='',inside=false,inCell=false;
    const rows=[],rowNumbers=[];
    await scan(tab.path,128,(tag,a)=>{
      if(tag==='row'){
        r=a.r?Number(a.r):r+1;
        row=r>=from&&r<=to?[]:null;col=-1;
      }else if(r>to&&(tag==='v'||tag==='t')){
        more=true;
      }else if(tag==='c'&&row){
        col=a.r?column(a.r):col+1;inCell=true;type=a.t||'';text='';
      }else if(inCell&&(tag==='v'||(tag==='t'&&type==='inlineStr'))){inside=true;part=tag;}
    },str=>{if(inside){text+=str;if(text.length>32767)reject('A cell exceeds 32,767 characters.');}},tag=>{
      if(tag===part)inside=false;
      if(tag==='c'&&inCell){
        inCell=false;
        if(!text.trim())return;
        if(col<0||col>=256)reject('Data beyond column IV. Export up to 256 columns at a time.');
        if(++cells>500000||(chars+=text.length)>6000000)reject('Too much data in this selection. Choose fewer rows or one sheet.');
        if(type==='s'){
          const i=Number(text);if(!Number.isSafeInteger(i)||i<0)reject('Invalid shared string reference.');
          if(!refs.has(i))refs.set(i,[]);
          refs.get(i).push([row,col]);row[col]='';
        }else row[col]=text;
      }else if(tag==='row'&&row){
        if(row.length){if(++rowsRead>20000)reject('Select one sheet or a smaller row range.');rows.push(row);rowNumbers.push(r);}
        row=null;
      }
    });
    if(rows.length)sheets.push({name:tab.name,rows,rowNumbers,date1904});
  }
  if(refs.size){
    let i=-1,active=false,capture=false,text='';
    await scan('xl/sharedStrings.xml',64,tag=>{
      if(tag==='si'){active=refs.has(++i);text='';}
      if(tag==='t'&&active)capture=true;
    },s=>{if(capture){text+=s;if(text.length>32767)reject('Shared string too long.');}},tag=>{
      if(tag==='t')capture=false;
      if(tag==='si'&&active){
        for(const [row,col] of refs.get(i)){
          if((chars+=text.length)>6000000)reject('Choose fewer rows to reduce text size.');
          row[col]=text;
        }
        refs.delete(i);active=false;
      }
    });
    if(refs.size)reject('Missing shared cell values in workbook.');
  }
  if(!sheets.length)reject('No saved values in this range. Select another sheet or row range.');
  return {sheets,more,rowsRead};
}
self.onmessage=async({data})=>{
  try{self.postMessage({result:await extract(data.buffer,data.range)});}
  catch(err){self.postMessage({error:err.message||'Cannot read this workbook.'});}
};
