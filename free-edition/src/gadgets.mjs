// Declarative gadgets. The same fixed schema is used for all manual and model-generated data.
// No HTML, scripts, formulas, URL fetching, tool execution or custom code is interpreted.
export const KINDS = ['table','checklist','mindmap','kpi','document'];
export class GadgetError extends Error {}
const bad = m => {throw new GadgetError(m)};
const object = (v,label) => {if(!v||typeof v!=='object'||Array.isArray(v))bad(label+' must be an object.');return v;};
const text=(v,max,label,min=1)=>{if(typeof v!=='string')bad(label+' must be text.');const s=v.trim();if(s.length<min||s.length>max)bad(label+' must be '+min+'–'+max+' characters.');return s;};
const arr=(v,max,label,min=0)=>{if(!Array.isArray(v)||v.length<min||v.length>max)bad(label+' must have '+min+'–'+max+' items.');return v;};
/** Validate and normalize a bounded gadget; discard all unknown fields. */
export function normalizeGadget(input){
  const {title,kind,data}=object(input,'Gadget');
  if(!KINDS.includes(kind))bad('Unknown gadget type.');
  const t=text(title,120,'Title');const d=object(data,'Data');let out;
  if(kind==='table'){
    const columns=arr(d.columns,8,'Columns',1).map(x=>text(x,50,'Column'));
    const rows=arr(d.rows,30,'Rows').map(row=>{
      if(!Array.isArray(row)||row.length!==columns.length)bad('Every row must match the number of columns.');
      return row.map(cell=>text(cell,180,'Cell',0));
    });
    out={columns,rows};
  }else if(kind==='checklist'){
    out={items:arr(d.items,40,'Items').map(item=>{
      const v=object(item,'Item');if(typeof v.done!=='boolean')bad('Item status must be true or false.');
      return {label:text(v.label,160,'Item label'),done:v.done};
    })};
  }else if(kind==='mindmap'){
    out={center:text(d.center,100,'Central topic'),branches:arr(d.branches,8,'Branches').map(b=>{
      const v=object(b,'Branch');return {label:text(v.label,100,'Branch label'),children:arr(v.children,6,'Child topics').map(x=>text(x,120,'Child topic'))};
    })};
  }else if(kind==='kpi'){
    out={metrics:arr(d.metrics,8,'Metrics',1).map(m=>{
      const v=object(m,'Metric');
      for(const k of ['actual','target'])if(typeof v[k]!=='number'||!Number.isFinite(v[k])||v[k]<0||v[k]>1e12)bad(k+' must be a finite number between 0 and 1 trillion.');
      return {label:text(v.label,80,'Metric label'),actual:v.actual,target:v.target,unit:text(v.unit??'',25,'Unit',0)};
    })};
  }else{
    out={body:text(d.body,7000,'Document body',0)};
  }
  if(JSON.stringify(out).length>16000)bad('Gadget data exceeds the storage limit.');
  return {title:t,kind,data:out};
}
export const SCHEMA_EXAMPLES={
  table:{columns:['Item','Quantity'],rows:[['Example','10']]},
  checklist:{items:[{label:'First action',done:false}]},
  mindmap:{center:'Main idea',branches:[{label:'Topic',children:['Detail']}]},
  kpi:{metrics:[{label:'Output',actual:80,target:100,unit:'pcs'}]},
  document:{body:'A short document'}
};
/** Extract one strict JSON object. Reject prose, executable content and invalid shapes. */
export function parseModelGadget(raw,kind,title){
  let s=typeof raw==='string'?raw.trim():'';
  if(s.startsWith('```json')&&s.endsWith('```'))s=s.slice(7,-3).trim();
  else if(s.startsWith('```')&&s.endsWith('```'))s=s.slice(3,-3).trim();
  let data;try{data=JSON.parse(s);}catch{bad('AI did not return valid gadget JSON. The attempt was counted; use the manual template or try tomorrow.');}
  return normalizeGadget({title,kind,data});
}
