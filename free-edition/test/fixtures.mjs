import {deflateRawSync} from 'node:zlib';
// Tiny generated, public-domain test fixtures; they contain no user's data.
const crc32=b=>{let c=0xffffffff;for(const x of b){c^=x;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;};
function zip(files,compressed=false){const locals=[],centers=[];let offset=0,centralSize=0;
  for(const [name,str] of Object.entries(files)){const n=Buffer.from(name),b=Buffer.from(str),crc=crc32(b),payload=compressed?deflateRawSync(b):b;const a=Buffer.alloc(30);a.writeUInt32LE(0x04034b50,0);a.writeUInt16LE(20,4);a.writeUInt32LE(crc,14);a.writeUInt16LE(compressed?8:0,8);a.writeUInt32LE(payload.length,18);a.writeUInt32LE(b.length,22);a.writeUInt16LE(n.length,26);locals.push(a,n,payload);
    const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt32LE(crc,16);c.writeUInt16LE(compressed?8:0,10);c.writeUInt32LE(payload.length,20);c.writeUInt32LE(b.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(offset,42);centers.push(c,n);offset+=a.length+n.length+payload.length;centralSize+=c.length+n.length;
  }const e=Buffer.alloc(22);e.writeUInt32LE(0x06054b50,0);e.writeUInt16LE(centers.length/2,8);e.writeUInt16LE(centers.length/2,10);e.writeUInt32LE(centralSize,12);e.writeUInt32LE(offset,16);return Buffer.concat([...locals,...centers,e]);}
export const sampleXlsx=()=>zip({
 'xl/workbook.xml':'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Production" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
 'xl/worksheets/sheet1.xml':'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Plan</t></is></c><c r="B1" t="inlineStr"><is><t>Actual</t></is></c></row><row r="2"><c r="A2"><v>600</v></c><c r="B2"><v>550</v></c></row></sheetData></worksheet>'
});
export function samplePDF(){
 const stream='BT /F1 12 Tf 30 100 Td (Orbit PDF test) Tj ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream'];
 let text='%PDF-1.4\n',offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(text.length);text+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}
 const start=text.length;text+='xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';return Buffer.from(text);
}

export function largeXlsx(){
  return zip({
    'xl/workbook.xml':'<workbook xmlns:r="urn:rel"><sheets><sheet name="Overall" r:id="a"/><sheet name="Sewing" r:id="b"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="a" Target="worksheets/a.xml"/><Relationship Id="b" Target="/xl/worksheets/b.xml"/></Relationships>',
    'xl/sharedStrings.xml':'<sst><si><t>Plan</t></si><si><t>Actual</t></si></sst>',
    'xl/styles.xml':'<styles>'+(' '.repeat(21*1024*1024))+'</styles>',
    'xl/worksheets/a.xml':'<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>'+
      Array.from({length:5100},(_,i)=>'<row r="'+(i+2)+'"><c r="A'+(i+2)+'"><v>100000</v></c><c r="B'+(i+2)+'"><f>A'+(i+2)+'-1</f><v>99999</v></c></row>').join('')+
      '</sheetData><!--'+('x'.repeat(13*1024*1024))+'--></worksheet>',
    'xl/worksheets/b.xml':'<worksheet><sheetData><row r="20"><c r="A20"><v>850</v></c><c r="C20"><v>810</v></c></row></sheetData></worksheet>'
  },true);
}
